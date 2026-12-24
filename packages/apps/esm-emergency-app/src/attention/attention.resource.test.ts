import { type FetchResponse, openmrsFetch } from '@openmrs/esm-framework';
import {
  assertFreshPatientIsAlive,
  endActiveQueueEntries,
  fetchDiagnosisConceptByUuid,
} from '@openmrs/esm-patient-common-lib';
import { mockConfig } from '../../test-utils/queue-entry';
import { closeVisit } from '../resources/emergency.resource';
import {
  fetchAttentionNotes,
  recordExit,
  saveAttentionNote,
  UnconfirmedNoteError,
  VisitEndedError,
} from './attention.resource';
import { toNoteEncounter } from './attention-note';

vi.mock('@openmrs/esm-patient-common-lib', async () => ({
  ...(await vi.importActual('@openmrs/esm-patient-common-lib')),
  assertFreshPatientIsAlive: vi.fn(),
  endActiveQueueEntries: vi.fn(),
  fetchDiagnosisConceptByUuid: vi.fn(),
}));
vi.mock('../resources/emergency.resource', async () => ({
  ...(await vi.importActual('../resources/emergency.resource')),
  closeVisit: vi.fn(),
}));

const mockOpenmrsFetch = vi.mocked(openmrsFetch);
const mockAssertFreshPatientIsAlive = vi.mocked(assertFreshPatientIsAlive);
const mockEndActiveQueueEntries = vi.mocked(endActiveQueueEntries);
const mockFetchDiagnosisConceptByUuid = vi.mocked(fetchDiagnosisConceptByUuid);

const connectionLost = new TypeError('Failed to fetch');
const notFound = Object.assign(new Error('Not found'), { response: { status: 404 } });

const note = toNoteEncounter(
  'note',
  { diagnoses: [], texts: { subjective: 'Refiere menos dolor' } },
  { patientUuid: 'patient', providerUuid: 'provider', visitUuid: 'visit' },
  mockConfig,
);

/** What the server answers to each request: `GET encounter`, `GET note`, `POST encounter`, `GET visit`… */
function mockServer(answers: Record<string, unknown>) {
  const requests: Array<string> = [];
  mockOpenmrsFetch.mockImplementation(async (url, { method = 'GET' } = {}) => {
    const [path] = url.replace('/ws/rest/v1/', '').split('?');
    const request = `${method} ${path}`;
    requests.push(request);
    if (!(request in answers)) throw new Error(`Unexpected request: ${request}`);
    const answer = answers[request];
    if (answer instanceof Error) throw answer;
    return { data: answer } as FetchResponse;
  });
  return requests;
}

beforeEach(() => {
  mockOpenmrsFetch.mockReset();
  mockAssertFreshPatientIsAlive.mockReset();
  mockEndActiveQueueEntries.mockReset();
  mockFetchDiagnosisConceptByUuid.mockReset();
});

describe('fetchAttentionNotes', () => {
  const coded = { uuid: 'pneumonia', display: 'NEUMONÍA, NO ESPECIFICADA' };
  const getEncounter = (uuid: string, encounterDatetime: string) => ({
    uuid,
    encounterDatetime,
    diagnoses: [{ diagnosis: { coded }, rank: 1, voided: false }],
  });

  beforeEach(() => {
    mockServer({
      'GET encounter': {
        results: [
          getEncounter('first', '2026-12-23T14:00:00.000+0000'),
          getEncounter('last', '2026-12-23T16:00:00.000+0000'),
        ],
      },
    });
  });

  it('reads the notes of this visit, the last one first, with the codes of their diagnoses', async () => {
    mockFetchDiagnosisConceptByUuid.mockResolvedValue({
      ...coded,
      names: [{ display: 'J189', conceptNameType: 'SHORT' }],
    });
    const notes = await fetchAttentionNotes('patient', 'visit', mockConfig);

    expect(notes.map(({ uuid }) => uuid)).toEqual(['last', 'first']);
    expect(notes[0].diagnoses).toEqual([
      { conceptUuid: 'pneumonia', code: 'J189', name: 'Neumonía, no especificada', type: 'presumptive' },
    ]);
    const { searchParams } = new URL(mockOpenmrsFetch.mock.calls[0][0], 'http://localhost');
    expect(Object.fromEntries(searchParams)).toMatchObject({
      encounterType: mockConfig.attentionEncounter.encounterTypeUuid,
      patient: 'patient',
      visit: 'visit',
    });
  });

  it('shows a diagnosis without its code if the catalog does not answer', async () => {
    mockFetchDiagnosisConceptByUuid.mockRejectedValue(connectionLost);
    const [{ diagnoses }] = await fetchAttentionNotes('patient', 'visit', mockConfig);
    expect(diagnoses).toEqual([expect.objectContaining({ code: undefined, name: 'Neumonía, no especificada' })]);
  });
});

describe('saveAttentionNote', () => {
  const openVisit = { 'GET visit/visit': { stopDatetime: null } };

  it('saves the note after checking that the visit is open and the patient is alive', async () => {
    const requests = mockServer({ ...openVisit, 'POST encounter': {} });
    await saveAttentionNote(note);

    expect(requests).toEqual(['GET visit/visit', 'POST encounter']);
    expect(mockAssertFreshPatientIsAlive).toHaveBeenCalledWith('patient');
    expect(mockOpenmrsFetch.mock.lastCall[1].body).toEqual(note);
  });

  it('does not write in a visit that somebody else has closed', async () => {
    const requests = mockServer({ 'GET visit/visit': { stopDatetime: '2026-12-23T16:00:00.000+0000' } });
    await expect(saveAttentionNote(note)).rejects.toBeInstanceOf(VisitEndedError);
    expect(requests).toEqual(['GET visit/visit']);
  });

  it('does not write about a deceased patient', async () => {
    const deceased = new Error('deceased');
    mockAssertFreshPatientIsAlive.mockRejectedValue(deceased);
    const requests = mockServer(openVisit);
    await expect(saveAttentionNote(note)).rejects.toBe(deceased);
    expect(requests).toEqual(['GET visit/visit']);
  });

  it('asks for the note when the answer is lost, before saying that it was not saved', async () => {
    mockServer({ ...openVisit, 'POST encounter': connectionLost, 'GET encounter/note': { uuid: 'note' } });
    await expect(saveAttentionNote(note)).resolves.toBeUndefined();

    mockServer({ ...openVisit, 'POST encounter': connectionLost, 'GET encounter/note': notFound });
    await expect(saveAttentionNote(note)).rejects.toBe(connectionLost);

    mockServer({ ...openVisit, 'POST encounter': connectionLost, 'GET encounter/note': connectionLost });
    await expect(saveAttentionNote(note)).rejects.toBeInstanceOf(UnconfirmedNoteError);
  });

  it('does not save twice a note that may be saved', async () => {
    const requests = mockServer({ 'GET encounter/note': { uuid: 'note' } });
    await saveAttentionNote(note, true);
    expect(requests).toEqual(['GET encounter/note']);

    const laterRequests = mockServer({ ...openVisit, 'GET encounter/note': notFound, 'POST encounter': {} });
    await saveAttentionNote(note, true);
    expect(laterRequests).toEqual(['GET encounter/note', 'GET visit/visit', 'POST encounter']);
  });
});

describe('recordExit', () => {
  const emergencyVisit = { uuid: 'visit', visitType: { uuid: mockConfig.emergencyVisitTypeUuid } };

  beforeEach(() => {
    mockServer({ 'GET queue-entry': { results: [{ uuid: 'entry' }] } });
  });

  it('takes the patient out of the queues of the service and closes the visit', async () => {
    await recordExit(emergencyVisit, mockConfig);

    const { searchParams } = new URL(mockOpenmrsFetch.mock.calls[0][0], 'http://localhost');
    expect(Object.fromEntries(searchParams)).toMatchObject({
      isEnded: 'false',
      location: mockConfig.emergencyLocationUuid,
      visit: 'visit',
    });
    expect(mockEndActiveQueueEntries).toHaveBeenCalledWith([{ uuid: 'entry' }]);
    expect(closeVisit).toHaveBeenCalledWith('visit');
  });

  it.each([
    ['is of another service, such as a hospital stay', { ...emergencyVisit, visitType: { uuid: 'hospital' } }, true],
    ['has to be closed by somebody else', emergencyVisit, false],
  ])('leaves open a visit that %s', async (_case, visit, closeVisitOnDisposition) => {
    await recordExit(visit, { ...mockConfig, closeVisitOnDisposition });
    expect(mockEndActiveQueueEntries).toHaveBeenCalledOnce();
    expect(closeVisit).not.toHaveBeenCalled();
  });

  it('does not close the visit if the patient is still in a queue', async () => {
    mockEndActiveQueueEntries.mockRejectedValue(connectionLost);
    await expect(recordExit(emergencyVisit, mockConfig)).rejects.toBe(connectionLost);
    expect(closeVisit).not.toHaveBeenCalled();
  });
});
