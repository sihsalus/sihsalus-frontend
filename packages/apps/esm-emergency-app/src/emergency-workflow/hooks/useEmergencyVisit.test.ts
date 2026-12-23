import {
  type FetchResponse,
  getDefaultsFromConfigSchema,
  openmrsFetch,
  restBaseUrl,
  showModal,
  showSnackbar,
  useConfig,
} from '@openmrs/esm-framework';
import {
  assertFreshPatientIsAlive,
  DECEASED_PATIENT_OPERATION_BLOCKED,
  getActiveQueueEntriesForVisit,
  getQueueEntriesForVisit,
  PATIENT_VITAL_STATUS_UNAVAILABLE,
} from '@openmrs/esm-patient-common-lib';
import { renderHook } from '@testing-library/react';
import { type Config, configSchema } from '../../config-schema';
import { MODALS } from '../../constants';
import {
  EMERGENCY_LOCATION_UNAVAILABLE,
  EMERGENCY_VISIT_UUID_UNAVAILABLE,
  type OpenVisit,
  useEmergencyVisit,
} from './useEmergencyVisit';

const mockAssertFreshPatientIsAlive = vi.mocked(assertFreshPatientIsAlive);
const mockGetActiveQueueEntriesForVisit = vi.mocked(getActiveQueueEntriesForVisit);
const mockGetQueueEntriesForVisit = vi.mocked(getQueueEntriesForVisit);
const mockOpenmrsFetch = vi.mocked(openmrsFetch);
const mockShowModal = vi.mocked(showModal);
const mockShowSnackbar = vi.mocked(showSnackbar);
const mockUseConfig = vi.mocked(useConfig<Config>);

vi.mock('@openmrs/esm-patient-common-lib', async () => ({
  ...(await vi.importActual('@openmrs/esm-patient-common-lib')),
  assertFreshPatientIsAlive: vi.fn(),
  getActiveQueueEntriesForVisit: vi.fn(),
  getQueueEntriesForVisit: vi.fn(),
}));

const config = getDefaultsFromConfigSchema(configSchema) as Config;
const notesAttributeTypeUuid = config.patientRegistration.administrativeNotesVisitAttributeTypeUuid;

const headers = new Headers({ Date: 'Wed, 12 Aug 2026 15:00:00 GMT' });
const respond = (data: unknown) => ({ data, headers, status: 200 }) as FetchResponse;
const respondWithVisits = (...results: Array<OpenVisit>) => respond({ results });
const respondWithQueueEntries = (...results: Array<{ startedAt: string; endedAt: string | null }>) =>
  respond({ results }) as Awaited<ReturnType<typeof getQueueEntriesForVisit>>;

const emergencyVisit: OpenVisit = {
  uuid: 'emergency-visit',
  visitType: { uuid: config.emergencyVisitTypeUuid, display: 'Emergencia' },
  location: { uuid: config.emergencyLocationUuid, display: 'UPSS - EMERGENCIA' },
  startDatetime: '2026-08-12T12:00:00.000Z',
  stopDatetime: null,
  attributes: [],
  encounters: [],
};
const outpatientVisit: OpenVisit = {
  ...emergencyVisit,
  uuid: 'outpatient-visit',
  visitType: { uuid: 'outpatient', display: 'Atención Ambulatoria' },
  location: { uuid: 'outpatient-location', display: 'UPSS - CONSULTA EXTERNA' },
};

function getEmergencyVisit(arrivalDatetime?: string, administrativeNotes?: string) {
  const { result } = renderHook(() => useEmergencyVisit());
  return result.current.getOrCreateEmergencyVisit('patient-uuid', arrivalDatetime, administrativeNotes);
}

/** What was sent to an address. */
function getSentData(url: string) {
  const request = mockOpenmrsFetch.mock.calls.find(([calledUrl, init]) => calledUrl === url && init?.method === 'POST');
  return request?.[1].body as Record<string, string> | undefined;
}

/** Answers whether to close the visit of another service. */
function answerClosing(isConfirmed: boolean) {
  mockShowModal.mockImplementation((_name, props, onClose) => {
    queueMicrotask(isConfirmed ? (props.onConfirm as () => void) : onClose);
    return onClose;
  });
}

describe('useEmergencyVisit', () => {
  beforeEach(() => {
    mockOpenmrsFetch.mockReset();
    mockShowModal.mockReset();
    mockUseConfig.mockReturnValue(config);
    mockAssertFreshPatientIsAlive.mockReset();
    mockAssertFreshPatientIsAlive.mockResolvedValue({ dead: false, deathDate: null, isDeceased: false });
    mockGetActiveQueueEntriesForVisit.mockResolvedValue(respondWithQueueEntries());
    mockGetQueueEntriesForVisit.mockResolvedValue(respondWithQueueEntries());
  });

  describe('when the patient has no open visit', () => {
    it('creates an emergency visit at the arrival time, after checking that the patient is alive', async () => {
      mockOpenmrsFetch.mockResolvedValueOnce(respondWithVisits()).mockResolvedValueOnce(respond({ uuid: 'new-visit' }));

      await expect(getEmergencyVisit('2026-08-12T14:30:00.000Z')).resolves.toBe('new-visit');

      expect(getSentData('/ws/rest/v1/visit')).toEqual({
        patient: 'patient-uuid',
        visitType: config.emergencyVisitTypeUuid,
        location: config.emergencyLocationUuid,
        startDatetime: '2026-08-12T14:30:00.000Z',
      });
      expect(mockAssertFreshPatientIsAlive).toHaveBeenCalledWith('patient-uuid');
      expect(mockAssertFreshPatientIsAlive.mock.invocationCallOrder[0]).toBeLessThan(
        mockOpenmrsFetch.mock.invocationCallOrder[1],
      );
      expect(mockShowModal).not.toHaveBeenCalled();
    });

    it("never starts the visit later than the server's clock", async () => {
      mockOpenmrsFetch.mockResolvedValueOnce(respondWithVisits()).mockResolvedValueOnce(respond({ uuid: 'new-visit' }));

      await getEmergencyVisit('2026-08-12T15:20:00.000Z');

      expect(getSentData('/ws/rest/v1/visit').startDatetime).toBe('2026-08-12T15:00:00.000Z');
    });

    it('stores the administrative notes in the visit', async () => {
      const notes = {
        uuid: 'notes',
        attributeType: { uuid: notesAttributeTypeUuid },
        value: 'Ingreso por SAMU sin documentos',
      };
      mockOpenmrsFetch
        .mockResolvedValueOnce(respondWithVisits())
        .mockResolvedValueOnce(respond({ uuid: 'new-visit' }))
        .mockResolvedValueOnce(respond({ uuid: 'notes' }))
        .mockResolvedValueOnce(respond({ attributes: [notes] }));

      await getEmergencyVisit('2026-08-12T14:30:00.000Z', 'Ingreso por SAMU sin documentos');

      expect(getSentData('/ws/rest/v1/visit/new-visit/attribute')).toEqual({
        attributeType: notesAttributeTypeUuid,
        value: 'Ingreso por SAMU sin documentos',
      });
      expect(mockShowSnackbar).not.toHaveBeenCalled();
    });

    it('keeps the visit when the administrative notes cannot be saved', async () => {
      mockOpenmrsFetch
        .mockResolvedValueOnce(respondWithVisits())
        .mockResolvedValueOnce(respond({ uuid: 'new-visit' }))
        .mockRejectedValueOnce(new Error('attribute failure'))
        .mockResolvedValueOnce(respond({ attributes: [] }));

      await expect(getEmergencyVisit('2026-08-12T14:30:00.000Z', 'Ingreso por SAMU')).resolves.toBe('new-visit');

      expect(mockShowSnackbar).toHaveBeenCalledWith(
        expect.objectContaining({ kind: 'warning', title: 'Visita creada, observación pendiente' }),
      );
    });

    it('fails instead of using another location when the emergency one is not configured', async () => {
      mockUseConfig.mockReturnValue({ ...config, emergencyLocationUuid: '' });
      mockOpenmrsFetch.mockResolvedValueOnce(respondWithVisits());

      await expect(getEmergencyVisit()).rejects.toMatchObject({ code: EMERGENCY_LOCATION_UNAVAILABLE });
      expect(getSentData('/ws/rest/v1/visit')).toBeUndefined();
    });

    it('requires the new visit to have a UUID', async () => {
      mockOpenmrsFetch.mockResolvedValueOnce(respondWithVisits()).mockResolvedValueOnce(respond({}));

      await expect(getEmergencyVisit()).rejects.toMatchObject({ code: EMERGENCY_VISIT_UUID_UNAVAILABLE });
    });

    it('does not create a visit when it is not known whether the patient is alive', async () => {
      mockOpenmrsFetch.mockResolvedValueOnce(respondWithVisits());
      mockAssertFreshPatientIsAlive.mockRejectedValueOnce(
        Object.assign(new Error('vital status unavailable'), { code: PATIENT_VITAL_STATUS_UNAVAILABLE }),
      );

      await expect(getEmergencyVisit()).rejects.toMatchObject({ code: PATIENT_VITAL_STATUS_UNAVAILABLE });
      expect(getSentData('/ws/rest/v1/visit')).toBeUndefined();
    });
  });

  it('writes nothing when the open visits cannot be read', async () => {
    const lookupError = new TypeError('network unavailable');
    mockOpenmrsFetch.mockRejectedValueOnce(lookupError);

    await expect(getEmergencyVisit()).rejects.toBe(lookupError);
    expect(mockOpenmrsFetch).toHaveBeenCalledOnce();
  });

  describe('when the patient has an open emergency visit', () => {
    it('continues the recent one, after checking that the patient is alive', async () => {
      mockOpenmrsFetch.mockResolvedValueOnce(respondWithVisits(emergencyVisit));

      await expect(getEmergencyVisit()).resolves.toBe('emergency-visit');

      expect(mockAssertFreshPatientIsAlive).toHaveBeenCalledWith('patient-uuid');
      expect(mockOpenmrsFetch).toHaveBeenCalledOnce();
      expect(mockShowModal).not.toHaveBeenCalled();
    });

    it('continues an older one while the patient is in a queue', async () => {
      mockOpenmrsFetch.mockResolvedValueOnce(
        respondWithVisits({ ...emergencyVisit, startDatetime: '2026-08-10T12:00:00.000Z' }),
      );
      mockGetActiveQueueEntriesForVisit.mockResolvedValue(
        respondWithQueueEntries({ startedAt: '2026-08-10T12:00:00.000Z', endedAt: null }),
      );

      await expect(getEmergencyVisit()).resolves.toBe('emergency-visit');
      expect(mockShowModal).not.toHaveBeenCalled();
    });

    it.each([
      ['was left open days ago', { startDatetime: '2026-08-10T12:00:00.000Z' }],
      ['belongs to another location', { location: { uuid: 'other-location', display: 'Puesto de salud' } }],
    ])('asks before closing one that %s', async (_case, changes) => {
      const visit = { ...emergencyVisit, ...changes };
      mockOpenmrsFetch.mockResolvedValueOnce(respondWithVisits(visit));
      answerClosing(false);

      await expect(getEmergencyVisit()).resolves.toBeNull();
      expect(mockShowModal).toHaveBeenCalledWith(
        MODALS.CLOSE_OTHER_VISIT,
        expect.objectContaining({ visit }),
        expect.any(Function),
      );
    });

    it('does not continue it when the patient is deceased', async () => {
      mockOpenmrsFetch.mockResolvedValueOnce(respondWithVisits(emergencyVisit));
      mockAssertFreshPatientIsAlive.mockRejectedValueOnce(
        Object.assign(new Error('deceased patient'), { code: DECEASED_PATIENT_OPERATION_BLOCKED }),
      );

      await expect(getEmergencyVisit()).rejects.toMatchObject({ code: DECEASED_PATIENT_OPERATION_BLOCKED });
      expect(mockOpenmrsFetch).toHaveBeenCalledOnce();
    });

    it('adds the administrative notes that an earlier attempt could not save', async () => {
      const notes = { uuid: 'notes', attributeType: { uuid: notesAttributeTypeUuid }, value: 'Ingreso recuperado' };
      mockOpenmrsFetch
        .mockResolvedValueOnce(respondWithVisits(emergencyVisit))
        .mockResolvedValueOnce(respond({ uuid: 'notes' }))
        .mockResolvedValueOnce(respond({ attributes: [notes] }));

      await expect(getEmergencyVisit(undefined, ' Ingreso recuperado ')).resolves.toBe('emergency-visit');

      expect(mockAssertFreshPatientIsAlive).toHaveBeenCalledTimes(2);
      expect(getSentData('/ws/rest/v1/visit/emergency-visit/attribute')).toEqual({
        attributeType: notesAttributeTypeUuid,
        value: 'Ingreso recuperado',
      });
    });

    it('does not repeat administrative notes that the visit already has', async () => {
      const notes = { uuid: 'notes', attributeType: { uuid: notesAttributeTypeUuid }, value: 'Ingreso recuperado' };
      mockOpenmrsFetch.mockResolvedValueOnce(respondWithVisits({ ...emergencyVisit, attributes: [notes] }));

      await expect(getEmergencyVisit(undefined, 'Ingreso recuperado')).resolves.toBe('emergency-visit');
      expect(mockOpenmrsFetch).toHaveBeenCalledOnce();
      expect(mockAssertFreshPatientIsAlive).toHaveBeenCalledOnce();
    });

    it('says nothing when the notes were saved although the response was lost', async () => {
      const notes = { uuid: 'notes', attributeType: { uuid: notesAttributeTypeUuid }, value: 'Ingreso recuperado' };
      mockOpenmrsFetch
        .mockResolvedValueOnce(respondWithVisits(emergencyVisit))
        .mockRejectedValueOnce(new TypeError('response lost'))
        .mockResolvedValueOnce(respond({ attributes: [notes] }));

      await expect(getEmergencyVisit(undefined, 'Ingreso recuperado')).resolves.toBe('emergency-visit');
      expect(mockShowSnackbar).not.toHaveBeenCalled();
    });

    it.each([
      ['deceased', Object.assign(new Error('deceased during notes'), { code: DECEASED_PATIENT_OPERATION_BLOCKED })],
      ['network failure', new TypeError('network unavailable during notes')],
    ])('does not continue it when the check before the notes fails: %s', async (_state, guardError) => {
      mockOpenmrsFetch.mockResolvedValueOnce(respondWithVisits(emergencyVisit));
      mockAssertFreshPatientIsAlive
        .mockResolvedValueOnce({ dead: false, deathDate: null, isDeceased: false })
        .mockRejectedValueOnce(guardError);

      await expect(getEmergencyVisit(undefined, 'Ingreso recuperado')).rejects.toBe(guardError);
      expect(mockOpenmrsFetch).toHaveBeenCalledOnce();
      expect(mockShowSnackbar).not.toHaveBeenCalled();
    });
  });

  describe('when the patient has an open visit in another service', () => {
    it('closes it one second before the arrival, once it is confirmed', async () => {
      mockOpenmrsFetch
        .mockResolvedValueOnce(respondWithVisits(outpatientVisit))
        .mockResolvedValueOnce(respond({ uuid: 'outpatient-visit' }))
        .mockResolvedValueOnce(respond({ uuid: 'new-visit' }));
      answerClosing(true);

      await expect(getEmergencyVisit('2026-08-12T14:30:00.000Z')).resolves.toBe('new-visit');

      const closure = getSentData(`${restBaseUrl}/clinicalvisitclosure`);
      expect(closure.visitUuid).toBe('outpatient-visit');
      expect(new Date(closure.stopDatetime).toISOString()).toBe('2026-08-12T14:29:59.000Z');
      expect(getSentData('/ws/rest/v1/visit').startDatetime).toBe('2026-08-12T14:30:00.000Z');
    });

    it('leaves out nothing of what was recorded in it after the arrival', async () => {
      mockOpenmrsFetch
        .mockResolvedValueOnce(
          respondWithVisits({ ...outpatientVisit, encounters: [{ encounterDatetime: '2026-08-12T14:40:00.000Z' }] }),
        )
        .mockResolvedValueOnce(respond({ uuid: 'outpatient-visit' }))
        .mockResolvedValueOnce(respond({ uuid: 'new-visit' }));
      mockGetQueueEntriesForVisit.mockResolvedValue(
        respondWithQueueEntries({ startedAt: '2026-08-12T14:00:00.000Z', endedAt: '2026-08-12T14:45:00.000Z' }),
      );
      answerClosing(true);

      await getEmergencyVisit('2026-08-12T14:30:00.000Z');

      const { stopDatetime } = getSentData(`${restBaseUrl}/clinicalvisitclosure`);
      expect(new Date(stopDatetime).toISOString()).toBe('2026-08-12T14:45:00.000Z');
      expect(getSentData('/ws/rest/v1/visit').startDatetime).toBe('2026-08-12T14:45:01.000Z');
    });

    it('changes nothing when closing it is not confirmed', async () => {
      mockOpenmrsFetch.mockResolvedValueOnce(respondWithVisits(outpatientVisit));
      answerClosing(false);

      await expect(getEmergencyVisit()).resolves.toBeNull();
      expect(mockOpenmrsFetch).toHaveBeenCalledOnce();
    });

    it('does not create another visit when it cannot be closed', async () => {
      const closureError = Object.assign(new Error('forbidden'), { response: { status: 403 } });
      mockOpenmrsFetch.mockResolvedValueOnce(respondWithVisits(outpatientVisit)).mockRejectedValueOnce(closureError);
      answerClosing(true);

      await expect(getEmergencyVisit()).rejects.toBe(closureError);
      expect(getSentData('/ws/rest/v1/visit')).toBeUndefined();
    });
  });
});
