import { mockPatientUuid } from '../../test-utils/imaging';
import {
  mockConfig,
  mockImagingServer,
  mockOrder,
  mockOrderUrl,
  mockReport,
  mockReportGroup,
  mockReportPart,
} from '../../test-utils/imaging-service';
import { ExamConflictError } from './imaging-orders.resource';
import {
  fetchImagingReport,
  type ImagingReport,
  ReportCompletionError,
  saveImagingReport,
} from './imaging-report.resource';

const { findingsConceptUuid, diagnosisConceptUuid } = mockConfig;
const performedOrder = { ...mockOrder, fulfillerStatus: 'IN_PROGRESS' };
const texts = { findings: 'No fracture lines', diagnosis: 'Normal knee' };
const noReport: ImagingReport = { observations: {} };

describe('fetchImagingReport', () => {
  it('reads the report of that exam and who wrote its last version', async () => {
    const server = mockImagingServer(performedOrder);
    server.observations = [
      mockReportGroup([mockReportPart(findingsConceptUuid, 'Of another exam')], { order: { uuid: 'another-order' } }),
      mockReportGroup([mockReportPart(findingsConceptUuid, 'Deleted')], { voided: true }),
      mockReportGroup([
        mockReportPart(diagnosisConceptUuid, texts.diagnosis),
        mockReportPart(findingsConceptUuid, 'Previous version', { voided: true }),
        mockReportPart(findingsConceptUuid, texts.findings, {
          creator: { person: { uuid: 'corrector', display: 'Synthetic corrector' } },
          dateCreated: '2026-12-22T09:00:00.000-0500',
        }),
      ]),
    ];

    await expect(fetchImagingReport(mockOrder, mockConfig)).resolves.toEqual({
      observations: {
        findings: { uuid: 'saved-No fracture lines', value: 'No fracture lines' },
        diagnosis: { uuid: 'saved-Normal knee', value: 'Normal knee' },
      },
      author: { uuid: 'corrector', display: 'Synthetic corrector' },
      writtenOn: '2026-12-22T09:00:00.000-0500',
    });
  });

  it('never shows the report of another patient', async () => {
    mockImagingServer(performedOrder);
    const order = { ...mockOrder, patient: { ...mockOrder.patient, uuid: 'another-patient' } };

    await expect(fetchImagingReport(order, mockConfig)).rejects.toThrow();
  });
});

describe('saveImagingReport', () => {
  it('writes the whole report at once, without replacing the encounter, and completes the exam', async () => {
    const server = mockImagingServer(performedOrder);
    await saveImagingReport(performedOrder, texts, noReport, mockConfig);

    const observation = {
      person: mockPatientUuid,
      encounter: 'synthetic-encounter',
      order: 'synthetic-order',
      obsDatetime: expect.any(String),
    };
    expect(server.writes).toEqual([
      [
        '/ws/rest/v1/obs',
        {
          ...observation,
          concept: 'synthetic-exam',
          groupMembers: [
            { ...observation, concept: findingsConceptUuid, value: texts.findings },
            { ...observation, concept: diagnosisConceptUuid, value: texts.diagnosis },
          ],
        },
      ],
      [mockOrderUrl, { fulfillerStatus: 'COMPLETED' }],
    ]);
  });

  it('dates the report with the clock of the server', async () => {
    const server = mockImagingServer(performedOrder);
    await saveImagingReport(performedOrder, texts, noReport, mockConfig);

    const [[, { obsDatetime }]] = server.writes;
    expect(new Date(obsDatetime as string).toISOString()).toBe('2026-12-23T15:30:00.000Z');
  });

  it('corrects only the part that changed', async () => {
    const server = mockImagingServer({ ...mockOrder, fulfillerStatus: 'COMPLETED' });
    server.observations = [mockReport(texts.findings, 'Fracture')];
    const opened = await fetchImagingReport(mockOrder, mockConfig);
    await saveImagingReport(mockOrder, texts, opened, mockConfig);

    expect(server.writes).toEqual([['/ws/rest/v1/obs/saved-Fracture', { value: 'Normal knee' }]]);
  });

  it('adds the part that an unfinished report lacks', async () => {
    const server = mockImagingServer(performedOrder);
    server.observations = [mockReportGroup([mockReportPart(findingsConceptUuid, texts.findings)])];
    const opened = await fetchImagingReport(mockOrder, mockConfig);
    await saveImagingReport(performedOrder, texts, opened, mockConfig);

    const [[url, { groupMembers }]] = server.writes;
    expect(url).toBe('/ws/rest/v1/obs');
    expect(groupMembers).toEqual([expect.objectContaining({ concept: diagnosisConceptUuid, value: 'Normal knee' })]);
  });

  it('does not repeat the report when only the exam remained to be completed', async () => {
    const server = mockImagingServer(performedOrder);
    server.unavailable = /fulfillerdetails/;
    await expect(saveImagingReport(performedOrder, texts, noReport, mockConfig)).rejects.toThrow(ReportCompletionError);

    server.unavailable = null;
    server.observations = [mockReport(texts.findings, texts.diagnosis)];
    server.writes = [];
    await saveImagingReport(performedOrder, texts, noReport, mockConfig);
    expect(server.writes).toEqual([[mockOrderUrl, { fulfillerStatus: 'COMPLETED' }]]);
  });

  it.each([
    ['another person reported', { fulfillerStatus: 'COMPLETED' }, [mockReport('Fracture', 'Fracture')]],
    ['another person rejected', { fulfillerStatus: 'DECLINED' }, []],
    ['the clinician cancelled', { dateStopped: '2026-12-23T15:00:00.000+0000' }, []],
  ])('writes nothing on an exam that %s meanwhile', async (_, change, observations) => {
    const server = mockImagingServer(performedOrder);
    Object.assign(server.orders[0], change);
    server.observations = observations;

    await expect(saveImagingReport(performedOrder, texts, noReport, mockConfig)).rejects.toThrow(ExamConflictError);
    expect(server.writes).toEqual([]);
  });
});
