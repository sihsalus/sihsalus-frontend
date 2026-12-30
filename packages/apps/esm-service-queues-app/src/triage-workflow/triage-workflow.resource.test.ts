import { type FetchResponse, getConfig, openmrsFetch } from '@openmrs/esm-framework';
import {
  copyFinanciadorToVisit,
  FINANCIADOR_VISIT_ATTRIBUTE_TYPE_UUID,
  fetchPersonInsurance,
  fetchVisitInsurance,
  INSURANCE_NUMBER_VISIT_ATTRIBUTE_TYPE_UUID,
  type PersonInsurance,
  SIS_ACCREDITATION_ACTIVE_CONCEPT_UUID,
  SIS_ACCREDITATION_CHECKED_AT_VISIT_ATTRIBUTE_TYPE_UUID,
  SIS_ACCREDITATION_INACTIVE_CONCEPT_UUID,
  SIS_ACCREDITATION_STATUS_VISIT_ATTRIBUTE_TYPE_UUID,
  SIS_CONCEPT_UUID,
} from '@openmrs/esm-patient-common-lib';

import { transitionQueueEntry } from '../modals/queue-entry-actions.resource';
import { type QueueEntry } from '../types';
import {
  type AppointmentTriageConfig,
  getAppointmentTriageConfig,
  getLinkedAppointmentUuid,
  getPersonSisState,
  getSisState,
  getTriageState,
  refreshVisitSisStateFromPerson,
  revalidateCurrentSisState,
  selectAppointmentForQueueEntry,
  transitionTriagedPatient,
} from './triage-workflow.resource';

vi.mock('@openmrs/esm-patient-common-lib', async () => ({
  ...(await vi.importActual('@openmrs/esm-patient-common-lib')),
  copyFinanciadorToVisit: vi.fn(),
  fetchPersonInsurance: vi.fn(),
  fetchVisitInsurance: vi.fn(),
}));

vi.mock('../modals/queue-entry-actions.resource', () => ({
  transitionQueueEntry: vi.fn(),
}));

const appointmentAttributeTypeUuid = 'appointment-attribute-type-uuid';
const triageEncounterTypeUuid = 'triage-encounter-type-uuid';
const triageQueueUuid = 'triage-queue-uuid';
const destinationQueueUuid = 'destination-queue-uuid';
const waitingStatusUuid = 'waiting-status-uuid';

function mockFetchResponse<T>(data: T): FetchResponse<T> {
  return { data } as unknown as FetchResponse<T>;
}

const appointmentConfig: AppointmentTriageConfig = {
  appointmentVisitAttributeTypeUuid: appointmentAttributeTypeUuid,
  triageRouting: {
    enabled: true,
    encounterTypeUuid: triageEncounterTypeUuid,
    queueLocationUuid: 'triage-location-uuid',
    queueUuid: triageQueueUuid,
  },
  appointmentArrivalRules: [
    {
      appointmentLocationUuid: 'appointment-location-uuid',
      appointmentServiceUuid: 'appointment-service-uuid',
      queueUuid: destinationQueueUuid,
    },
  ],
};

const arrivalStartedAt = '2026-08-13T10:00:00.000-05:00';

function makeTriageEncounter(encounterDatetime: string, voided = false) {
  return {
    uuid: `triage-encounter-${encounterDatetime}`,
    encounterDatetime,
    encounterType: { uuid: triageEncounterTypeUuid },
    voided,
  };
}

function makeQueueEntry({
  triaged = false,
  sis = true,
  includeNumber = true,
  includeCheckedAt = true,
} = {}): QueueEntry {
  return {
    uuid: 'queue-entry-uuid',
    patient: { uuid: 'patient-uuid' },
    priority: { uuid: 'priority-uuid' },
    queue: { uuid: triageQueueUuid },
    startedAt: arrivalStartedAt,
    visit: {
      uuid: 'visit-uuid',
      attributes: [
        { attributeType: { uuid: appointmentAttributeTypeUuid }, value: 'appointment-uuid' },
        ...(sis
          ? [
              { attributeType: { uuid: FINANCIADOR_VISIT_ATTRIBUTE_TYPE_UUID }, value: SIS_CONCEPT_UUID },
              ...(includeNumber
                ? [{ attributeType: { uuid: INSURANCE_NUMBER_VISIT_ATTRIBUTE_TYPE_UUID }, value: 'SIS-123' }]
                : []),
              {
                attributeType: { uuid: SIS_ACCREDITATION_STATUS_VISIT_ATTRIBUTE_TYPE_UUID },
                value: '9b3df0a1-0c58-4f55-9868-9c38f1db2051',
              },
              ...(includeCheckedAt
                ? [
                    {
                      attributeType: { uuid: SIS_ACCREDITATION_CHECKED_AT_VISIT_ATTRIBUTE_TYPE_UUID },
                      value: '2026-08-11T14:30:00.000-05:00',
                    },
                  ]
                : []),
            ]
          : []),
      ],
      encounters: triaged ? [makeTriageEncounter('2026-08-13T10:05:00.000-05:00')] : [],
    },
  } as unknown as QueueEntry;
}

describe('outpatient triage workflow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(fetchPersonInsurance).mockResolvedValue({
      insuranceTypeUuid: SIS_CONCEPT_UUID,
      insuranceCode: 'SIS-123',
      accreditationStatusUuid: SIS_ACCREDITATION_ACTIVE_CONCEPT_UUID,
      accreditationCheckedAt: '2026-08-13T10:00:00.000-05:00',
      verificationMethod: 'siasis-adt',
    });
    vi.mocked(getConfig).mockImplementation(async (moduleName) => {
      if (moduleName === '@sihsalus/esm-service-queues-app') {
        return {
          appointmentTriage: appointmentConfig,
          concepts: { defaultStatusConceptUuid: waitingStatusUuid },
        };
      }
      throw new Error(`Unexpected config request: ${moduleName}`);
    });
  });

  it('loads triage routing from the queue module without requiring the appointments module', async () => {
    await expect(getAppointmentTriageConfig()).resolves.toEqual(appointmentConfig);
    expect(getConfig).toHaveBeenCalledWith('@sihsalus/esm-service-queues-app');
    expect(getConfig).not.toHaveBeenCalledWith('@sihsalus/esm-appointments-app');
  });

  it('derives the appointment, SIS, and triage states from the active visit', () => {
    const pendingEntry = makeQueueEntry();
    const completedEntry = makeQueueEntry({ triaged: true });
    const nonSisEntry = makeQueueEntry({ sis: false });
    nonSisEntry.visit.attributes.push({
      uuid: 'non-sis-financiador-attribute-uuid',
      attributeType: { uuid: FINANCIADOR_VISIT_ATTRIBUTE_TYPE_UUID },
      value: 'essalud-concept-uuid',
    });

    expect(getLinkedAppointmentUuid(pendingEntry, appointmentConfig)).toBe('appointment-uuid');
    expect(getSisState(pendingEntry)).toBe('active');
    expect(getSisState(makeQueueEntry({ sis: false }))).toBe('missing');
    expect(getSisState(nonSisEntry)).toBe('notApplicable');
    expect(getTriageState(pendingEntry, appointmentConfig)).toBe('pending');
    expect(getTriageState(completedEntry, appointmentConfig)).toBe('completed');
  });

  it('keeps triage pending for a legacy entry in the triage queue without an appointment attribute', () => {
    const entry = makeQueueEntry();
    entry.visit.attributes = entry.visit.attributes.filter(
      (attribute) => attribute.attributeType?.uuid !== appointmentAttributeTypeUuid,
    );

    expect(getTriageState(entry, appointmentConfig)).toBe('pending');
  });

  describe('triage of each arrival', () => {
    const withEncounters = (encounters: Array<ReturnType<typeof makeTriageEncounter>>, overrides = {}) =>
      ({
        ...makeQueueEntry(),
        ...overrides,
        visit: { ...makeQueueEntry().visit, encounters },
      }) as unknown as QueueEntry;

    it('asks for triage again when the only triage was saved before this arrival', () => {
      const entry = withEncounters([makeTriageEncounter('2026-08-13T08:30:00.000-05:00')]);

      expect(getTriageState(entry, appointmentConfig)).toBe('pending');
    });

    it('accepts the triage saved after the patient entered the triage queue', () => {
      const entry = withEncounters([
        makeTriageEncounter('2026-08-13T08:30:00.000-05:00'),
        makeTriageEncounter('2026-08-13T10:05:00.000-05:00'),
      ]);

      expect(getTriageState(entry, appointmentConfig)).toBe('completed');
    });

    it('does not count a voided triage of this arrival', () => {
      const entry = withEncounters([
        makeTriageEncounter('2026-08-13T08:30:00.000-05:00'),
        makeTriageEncounter('2026-08-13T10:05:00.000-05:00', true),
      ]);

      expect(getTriageState(entry, appointmentConfig)).toBe('pending');
    });

    it('reads the dates as the server sends them, with an offset without a colon', () => {
      const startedAt = '2026-08-13T15:00:00.000+0000';

      expect(
        getTriageState(
          withEncounters([makeTriageEncounter('2026-08-13T15:00:00.000+0000')], { startedAt }),
          appointmentConfig,
        ),
      ).toBe('completed');
      expect(
        getTriageState(
          withEncounters([makeTriageEncounter('2026-08-13T14:59:59.000+0000')], { startedAt }),
          appointmentConfig,
        ),
      ).toBe('pending');
    });

    it.each([undefined, 'not-a-date'])(
      'keeps triage pending when the triage queue entry has no valid start: %s',
      (startedAt) => {
        const entry = withEncounters([makeTriageEncounter('2026-08-13T10:05:00.000-05:00')], { startedAt });

        expect(getTriageState(entry, appointmentConfig)).toBe('pending');
      },
    );

    it('keeps triage pending when the triage of this arrival has no valid date', () => {
      const entry = withEncounters([makeTriageEncounter('not-a-date')]);

      expect(getTriageState(entry, appointmentConfig)).toBe('pending');
    });

    it('still accepts any triage of the visit once the patient left the triage queue', () => {
      const appointment = {
        uuid: 'appointment-uuid',
        location: { uuid: 'appointment-location-uuid' },
        service: { uuid: 'appointment-service-uuid' },
      };
      const entry = withEncounters([makeTriageEncounter('2026-08-13T10:05:00.000-05:00')], {
        queue: { uuid: destinationQueueUuid },
        startedAt: '2026-08-13T10:06:00.000-05:00',
      });

      expect(getTriageState(entry, appointmentConfig, appointment)).toBe('completed');
    });
  });

  it('recovers the appointment hour using the same patient, date and UPSS', () => {
    const entry = {
      ...makeQueueEntry(),
      startedAt: '2026-08-13T10:05:00.000-05:00',
      visit: {
        ...makeQueueEntry().visit,
        startDatetime: '2026-08-13T10:05:00.000-05:00',
        location: { uuid: 'appointment-location-uuid' },
      },
    } as QueueEntry;
    const appointments = [
      {
        uuid: 'other-patient',
        patient: { uuid: 'other-patient-uuid' },
        location: { uuid: 'appointment-location-uuid' },
        startDateTime: '2026-08-13T10:00:00.000-05:00',
        status: 'CheckedIn',
      },
      {
        uuid: 'wrong-upss',
        patient: { uuid: 'patient-uuid' },
        location: { uuid: 'other-location-uuid' },
        startDateTime: '2026-08-13T10:00:00.000-05:00',
        status: 'CheckedIn',
      },
      {
        uuid: 'scheduled-nearby',
        patient: { uuid: 'patient-uuid' },
        location: { uuid: 'appointment-location-uuid' },
        startDateTime: '2026-08-13T10:10:00.000-05:00',
        status: 'Scheduled',
      },
      {
        uuid: 'checked-in-appointment',
        patient: { uuid: 'patient-uuid' },
        location: { uuid: 'appointment-location-uuid' },
        startDateTime: Date.parse('2026-08-13T11:00:00.000-05:00'),
        status: 'CheckedIn',
      },
    ];

    expect(selectAppointmentForQueueEntry(entry, appointments)?.uuid).toBe('checked-in-appointment');
  });

  it('does not expose an active SIS state when the visit bundle is incomplete', () => {
    expect(getSisState(makeQueueEntry({ includeNumber: false }))).toBe('missing');
    expect(getSisState(makeQueueEntry({ includeCheckedAt: false }))).toBe('missing');
  });

  it('derives the queue status from the patient current affiliation', () => {
    const insurance: PersonInsurance = {
      insuranceTypeUuid: SIS_CONCEPT_UUID,
      insuranceCode: 'SIS-123',
      accreditationStatusUuid: SIS_ACCREDITATION_INACTIVE_CONCEPT_UUID,
      accreditationCheckedAt: '2026-08-13T10:00:00.000-05:00',
      verificationMethod: null,
    };

    expect(getPersonSisState(insurance)).toBe('inactive');
  });

  it('treats an unverified temporary affiliation as incomplete coverage at person level', () => {
    // Caso real de la marcha blanca (E-11138562, «Afiliación Temporal»).
    const insurance: PersonInsurance = {
      insuranceTypeUuid: SIS_CONCEPT_UUID,
      insuranceCode: 'E-11138562',
      accreditationStatusUuid: SIS_ACCREDITATION_ACTIVE_CONCEPT_UUID,
      accreditationCheckedAt: '2026-08-13T10:00:00.000-05:00',
      verificationMethod: null,
    };

    // Con evidencia confiable acredita; sin ella, el estado de persona debe
    // coincidir con el de la visita tras el copiado (que descarta el código),
    // para que la revalidación no reviente con «no pudo sincronizarse» ni el
    // camino sin permisos de visita deje pasar la afiliación no verificada.
    expect(getPersonSisState({ ...insurance, verificationMethod: 'siasis-adt' })).toBe('active');
    expect(getPersonSisState(insurance)).toBe('missing');
  });

  it('persists current patient coverage into the visit and verifies the stored result', async () => {
    vi.mocked(copyFinanciadorToVisit).mockResolvedValue({ ok: true, skipped: false, created: 0, updated: 1 });
    vi.mocked(fetchVisitInsurance).mockResolvedValue({
      financiadorUuid: SIS_CONCEPT_UUID,
      insuranceNumber: 'SIS-123',
      accreditationStatusUuid: SIS_ACCREDITATION_ACTIVE_CONCEPT_UUID,
      accreditationCheckedAt: '2026-08-13T10:00:00.000-05:00',
    });

    await expect(refreshVisitSisStateFromPerson(makeQueueEntry())).resolves.toBe('active');
    expect(copyFinanciadorToVisit).toHaveBeenCalledWith({
      patientUuid: 'patient-uuid',
      visitUuid: 'visit-uuid',
      onlyFillMissing: false,
    });
    expect(fetchVisitInsurance).toHaveBeenCalledWith('visit-uuid');
  });

  it('validates current patient coverage without mutating the visit when the user lacks visit-edit access', async () => {
    vi.mocked(fetchPersonInsurance).mockResolvedValue({
      insuranceTypeUuid: SIS_CONCEPT_UUID,
      insuranceCode: 'SIS-123',
      accreditationStatusUuid: SIS_ACCREDITATION_INACTIVE_CONCEPT_UUID,
      accreditationCheckedAt: '2026-08-13T10:00:00.000-05:00',
      verificationMethod: null,
    });

    await expect(revalidateCurrentSisState(makeQueueEntry(), false)).resolves.toBe('inactive');
    expect(copyFinanciadorToVisit).not.toHaveBeenCalled();
    expect(fetchVisitInsurance).not.toHaveBeenCalled();
  });

  const checkedIn = {
    uuid: 'appointment-uuid',
    patient: { uuid: 'patient-uuid' },
    location: { uuid: 'appointment-location-uuid' },
    service: { uuid: 'appointment-service-uuid' },
    status: 'CheckedIn',
  };

  it.each([
    { status: 'Cancelled' },
    { status: 'Completed' },
    { status: 'Missed' },
    { status: 'Scheduled' },
    { status: 'Requested' },
    { status: 'WaitList' },
    { status: 'Unknown' },
    { status: undefined },
    { voided: true },
    { service: undefined },
    { location: undefined },
    { patient: { uuid: 'other-patient' } },
    { patient: undefined },
    { uuid: 'other-appointment' },
  ])('stops routing on a conflicting or unverified appointment %j', async (change) => {
    vi.mocked(openmrsFetch).mockResolvedValueOnce(mockFetchResponse({ ...checkedIn, ...change }));
    await expect(transitionTriagedPatient(makeQueueEntry({ triaged: true }))).rejects.toThrow();
    expect(transitionQueueEntry).not.toHaveBeenCalled();
  });

  it('does not route if more than one destination rule matches', async () => {
    vi.mocked(getConfig).mockResolvedValueOnce({
      appointmentTriage: {
        ...appointmentConfig,
        appointmentArrivalRules: [
          ...appointmentConfig.appointmentArrivalRules,
          ...appointmentConfig.appointmentArrivalRules,
        ],
      },
    });
    vi.mocked(openmrsFetch).mockResolvedValueOnce(mockFetchResponse(checkedIn));
    await expect(transitionTriagedPatient(makeQueueEntry({ triaged: true }))).rejects.toThrow();
    expect(transitionQueueEntry).not.toHaveBeenCalled();
  });

  it('does not route when the appointment cannot be verified online', async () => {
    vi.mocked(openmrsFetch).mockRejectedValueOnce(new Error('Synthetic network failure'));
    await expect(transitionTriagedPatient(makeQueueEntry({ triaged: true }))).rejects.toThrow();
    expect(transitionQueueEntry).not.toHaveBeenCalled();
  });

  it.each(['CheckedIn', 'Arrived'])('fresh-checks %s and preserves priority while waiting for care', async (status) => {
    vi.mocked(openmrsFetch).mockResolvedValueOnce(mockFetchResponse({ ...checkedIn, status }));
    vi.mocked(transitionQueueEntry).mockResolvedValue(mockFetchResponse(makeQueueEntry({ triaged: true })));

    await transitionTriagedPatient(makeQueueEntry({ triaged: true }));

    expect(openmrsFetch).toHaveBeenCalledWith(
      expect.stringContaining('/appointments/appointment-uuid'),
      expect.objectContaining({ cache: 'no-store' }),
    );
    expect(transitionQueueEntry).toHaveBeenCalledWith({
      queueEntryToTransition: 'queue-entry-uuid',
      newQueue: destinationQueueUuid,
      newPriority: 'priority-uuid',
      newStatus: waitingStatusUuid,
      expectedSource: {
        appointmentUuid: 'appointment-uuid',
        appointmentAttributeTypeUuid,
        priorityUuid: 'priority-uuid',
        patientUuid: 'patient-uuid',
        visitUuid: 'visit-uuid',
        queueUuid: triageQueueUuid,
      },
    });
  });

  describe('visit shared by more than one appointment', () => {
    const laterDestinationQueueUuid = 'later-destination-queue-uuid';
    const laterCheckedIn = {
      ...checkedIn,
      uuid: 'later-appointment-uuid',
      service: { uuid: 'later-appointment-service-uuid' },
    };
    const earlierLink = { value: 'appointment-uuid', dateCreated: '2026-08-13T08:00:00.000-05:00' };
    const laterLink = { value: 'later-appointment-uuid', dateCreated: '2026-08-13T10:00:00.000-05:00' };
    const sourceUnconfirmed = 'No se pudo confirmar el origen de la derivación de triaje.';
    const arrivalUnverified = 'No se pudo verificar la llegada del paciente a la cita de triaje.';
    const linkMissing = 'La consulta no conserva el vínculo con la cita que originó el triaje.';

    type SyntheticLink = { value?: string; dateCreated?: string; voided?: boolean };

    function toLinkAttributes(links: Array<SyntheticLink>) {
      return links.map((link) => ({ attributeType: { uuid: appointmentAttributeTypeUuid }, ...link }));
    }

    /** Queue entry as the worklist holds it: the links arrive without their creation date. */
    function makeSharedVisitEntry(links: Array<SyntheticLink> = [earlierLink, laterLink]): QueueEntry {
      const entry = makeQueueEntry({ triaged: true });
      const attributes = toLinkAttributes(links.map(({ value, voided }) => ({ value, voided })));
      return { ...entry, visit: { ...entry.visit, attributes } } as unknown as QueueEntry;
    }

    /** Fresh read of the visit links that the transition makes before choosing an appointment. */
    function mockFreshVisitLinks(links: Array<SyntheticLink>) {
      vi.mocked(openmrsFetch).mockResolvedValueOnce(
        mockFetchResponse({ uuid: 'visit-uuid', attributes: toLinkAttributes(links) }),
      );
    }

    beforeEach(() => {
      vi.mocked(getConfig).mockResolvedValue({
        appointmentTriage: {
          ...appointmentConfig,
          appointmentArrivalRules: [
            ...appointmentConfig.appointmentArrivalRules,
            {
              appointmentLocationUuid: 'appointment-location-uuid',
              appointmentServiceUuid: 'later-appointment-service-uuid',
              queueUuid: laterDestinationQueueUuid,
            },
          ],
        },
        concepts: { defaultStatusConceptUuid: waitingStatusUuid },
      });
      vi.mocked(transitionQueueEntry).mockResolvedValue(mockFetchResponse(makeQueueEntry({ triaged: true })));
    });

    it.each([
      { order: 'last', freshLinks: [earlierLink, laterLink] },
      { order: 'first', freshLinks: [laterLink, earlierLink] },
    ])('routes to the queue of the latest arrival when its link is listed $order', async ({ freshLinks }) => {
      mockFreshVisitLinks(freshLinks);
      vi.mocked(openmrsFetch).mockResolvedValueOnce(mockFetchResponse(laterCheckedIn));

      await transitionTriagedPatient(makeSharedVisitEntry());

      expect(openmrsFetch).toHaveBeenCalledTimes(2);
      expect(openmrsFetch).toHaveBeenNthCalledWith(
        1,
        expect.stringContaining('/visit/visit-uuid'),
        expect.objectContaining({ cache: 'no-store' }),
      );
      expect(openmrsFetch).toHaveBeenNthCalledWith(
        2,
        expect.stringContaining('/appointments/later-appointment-uuid'),
        expect.objectContaining({ cache: 'no-store' }),
      );
      expect(transitionQueueEntry).toHaveBeenCalledTimes(1);
      expect(transitionQueueEntry).toHaveBeenCalledWith({
        queueEntryToTransition: 'queue-entry-uuid',
        newQueue: laterDestinationQueueUuid,
        newPriority: 'priority-uuid',
        newStatus: waitingStatusUuid,
        expectedSource: {
          appointmentUuid: 'later-appointment-uuid',
          appointmentAttributeTypeUuid,
          priorityUuid: 'priority-uuid',
          patientUuid: 'patient-uuid',
          visitUuid: 'visit-uuid',
          queueUuid: triageQueueUuid,
        },
      });
    });

    it('reads the link dates as the server sends them, with an offset without a colon', async () => {
      mockFreshVisitLinks([
        { ...laterLink, dateCreated: '2026-08-13T15:00:00.000+0000' },
        { ...earlierLink, dateCreated: '2026-08-13T13:00:00.000+0000' },
      ]);
      vi.mocked(openmrsFetch).mockResolvedValueOnce(mockFetchResponse(laterCheckedIn));

      await transitionTriagedPatient(makeSharedVisitEntry());

      expect(transitionQueueEntry).toHaveBeenCalledTimes(1);
      expect(transitionQueueEntry).toHaveBeenCalledWith(
        expect.objectContaining({
          newQueue: laterDestinationQueueUuid,
          expectedSource: expect.objectContaining({ appointmentUuid: 'later-appointment-uuid' }),
        }),
      );
    });

    it('follows the link dates and not the order in which the worklist received the links', async () => {
      mockFreshVisitLinks([{ ...earlierLink, dateCreated: '2026-08-13T11:00:00.000-05:00' }, laterLink]);
      vi.mocked(openmrsFetch).mockResolvedValueOnce(mockFetchResponse(checkedIn));

      await transitionTriagedPatient(makeSharedVisitEntry());

      expect(transitionQueueEntry).toHaveBeenCalledWith(
        expect.objectContaining({
          newQueue: destinationQueueUuid,
          expectedSource: expect.objectContaining({ appointmentUuid: 'appointment-uuid' }),
        }),
      );
    });

    it('shows the appointment of the latest active link in the worklist', () => {
      expect(getLinkedAppointmentUuid(makeSharedVisitEntry(), appointmentConfig)).toBe('later-appointment-uuid');
    });

    it('never reads a voided link', () => {
      const voidedLaterLink = { ...laterLink, voided: true };
      const shownAppointmentUuid = (links: Array<SyntheticLink>) =>
        getLinkedAppointmentUuid(makeSharedVisitEntry(links), appointmentConfig);

      expect(shownAppointmentUuid([voidedLaterLink, earlierLink])).toBe('appointment-uuid');
      expect(shownAppointmentUuid([earlierLink, voidedLaterLink])).toBe('appointment-uuid');
      expect(shownAppointmentUuid([voidedLaterLink])).toBeNull();
    });

    it('routes by the only active link when the first link of the visit is voided', async () => {
      vi.mocked(openmrsFetch).mockResolvedValueOnce(mockFetchResponse(checkedIn));

      await transitionTriagedPatient(makeSharedVisitEntry([{ ...laterLink, voided: true }, earlierLink]));

      expect(openmrsFetch).toHaveBeenCalledTimes(1);
      expect(openmrsFetch).toHaveBeenCalledWith(
        expect.stringContaining('/appointments/appointment-uuid'),
        expect.objectContaining({ cache: 'no-store' }),
      );
      expect(transitionQueueEntry).toHaveBeenCalledWith(
        expect.objectContaining({
          newQueue: destinationQueueUuid,
          expectedSource: expect.objectContaining({ appointmentUuid: 'appointment-uuid' }),
        }),
      );
    });

    it('ignores a later link that the fresh read reports as voided', async () => {
      mockFreshVisitLinks([earlierLink, { ...laterLink, voided: true }]);
      vi.mocked(openmrsFetch).mockResolvedValueOnce(mockFetchResponse(checkedIn));

      await transitionTriagedPatient(makeSharedVisitEntry());

      expect(openmrsFetch).toHaveBeenNthCalledWith(
        2,
        expect.stringContaining('/appointments/appointment-uuid'),
        expect.objectContaining({ cache: 'no-store' }),
      );
      expect(transitionQueueEntry).toHaveBeenCalledWith(
        expect.objectContaining({
          newQueue: destinationQueueUuid,
          expectedSource: expect.objectContaining({ appointmentUuid: 'appointment-uuid' }),
        }),
      );
    });

    it('does not route when every link of the visit is voided', async () => {
      const entry = makeSharedVisitEntry([
        { ...earlierLink, voided: true },
        { ...laterLink, voided: true },
      ]);

      await expect(transitionTriagedPatient(entry)).rejects.toThrow(linkMissing);
      expect(openmrsFetch).not.toHaveBeenCalled();
      expect(transitionQueueEntry).not.toHaveBeenCalled();
    });

    it('reads a repeated link to the same appointment as a single appointment', async () => {
      vi.mocked(openmrsFetch).mockResolvedValueOnce(mockFetchResponse(checkedIn));

      await transitionTriagedPatient(makeSharedVisitEntry([earlierLink, earlierLink]));

      expect(openmrsFetch).toHaveBeenCalledTimes(1);
      expect(transitionQueueEntry).toHaveBeenCalledWith(
        expect.objectContaining({ expectedSource: expect.objectContaining({ appointmentUuid: 'appointment-uuid' }) }),
      );
    });

    it.each([
      { patient: { uuid: 'other-patient-uuid' } },
      { voided: true },
      { status: 'Cancelled' },
      { status: 'Scheduled' },
    ])('stops instead of falling back to the earlier appointment when the chosen one is %j', async (change) => {
      mockFreshVisitLinks([earlierLink, laterLink]);
      vi.mocked(openmrsFetch).mockResolvedValueOnce(mockFetchResponse({ ...laterCheckedIn, ...change }));

      await expect(transitionTriagedPatient(makeSharedVisitEntry())).rejects.toThrow(arrivalUnverified);
      expect(openmrsFetch).toHaveBeenCalledTimes(2);
      expect(transitionQueueEntry).not.toHaveBeenCalled();
    });

    it.each([
      { reason: 'a link has no creation date', freshLinks: [earlierLink, { value: laterLink.value }] },
      {
        reason: 'a link has an unreadable creation date',
        freshLinks: [earlierLink, { ...laterLink, dateCreated: 'not-a-date' }],
      },
      {
        reason: 'two appointments were linked at the same instant',
        freshLinks: [earlierLink, { ...laterLink, dateCreated: earlierLink.dateCreated }],
      },
      { reason: 'the fresh read has no active link', freshLinks: [{ ...laterLink, voided: true }] },
    ])('does not route when $reason', async ({ freshLinks }) => {
      mockFreshVisitLinks(freshLinks);

      await expect(transitionTriagedPatient(makeSharedVisitEntry())).rejects.toThrow(sourceUnconfirmed);
      expect(openmrsFetch).toHaveBeenCalledTimes(1);
      expect(transitionQueueEntry).not.toHaveBeenCalled();
    });

    it('does not route when the visit links cannot be read online', async () => {
      vi.mocked(openmrsFetch).mockRejectedValueOnce(new Error('Synthetic network failure'));

      await expect(transitionTriagedPatient(makeSharedVisitEntry())).rejects.toThrow('Synthetic network failure');
      expect(openmrsFetch).toHaveBeenCalledTimes(1);
      expect(transitionQueueEntry).not.toHaveBeenCalled();
    });
  });
});
