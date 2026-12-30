import {
  getDefaultsFromConfigSchema,
  launchWorkspace2,
  navigate,
  showSnackbar,
  useConfig,
  usePatient,
  userHasAccess,
  useSession,
} from '@openmrs/esm-framework';
import {
  fetchFreshPatientVitalStatus,
  fetchPersonInsurance,
  fetchVisitInsurance,
  getPersonSisFinancingState,
  getSisFinancingState,
  safeCopyFinanciadorToVisit,
} from '@openmrs/esm-patient-common-lib';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import dayjs from 'dayjs';

import { type AppointmentArrivalRule, type ConfigObject, configSchema } from '../../config-schema';
import {
  appointmentsCompanionPersonRegistrationWorkspace,
  appointmentsCompanionPersonSearchWorkspace,
  clinicalChartPrivilege,
} from '../../constants';
import {
  changeAppointmentStatus,
  ensureAppointmentVisitLink,
  getAppointmentStatus,
} from '../../patient-appointments/patient-appointments.resource';
import { type Appointment, AppointmentKind, AppointmentStatus } from '../../types';
import AppointmentArrivalModal from './appointment-arrival.modal';
import { assertArrivalPaymentAttributeConfigured, ensureArrivalPaymentSaved } from './arrival-payment.resource';
import { getActiveVisitsForPatient } from './batch-change-appointment-statuses.resources';

vi.mock('./arrival-payment.resource', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./arrival-payment.resource')>()),
  assertArrivalPaymentAttributeConfigured: vi.fn(),
  ensureArrivalPaymentSaved: vi.fn(),
}));

vi.mock('../../patient-appointments/patient-appointments.resource', () => ({
  APPOINTMENT_VISIT_LINK_CONFIGURATION_MISSING: 'APPOINTMENT_VISIT_LINK_CONFIGURATION_MISSING',
  changeAppointmentStatus: vi.fn(),
  ensureAppointmentVisitLink: vi.fn(),
  getAppointmentStatus: vi.fn(),
}));

vi.mock('../../form/appointments-form.resource', () => ({
  useMutateAppointments: vi.fn().mockReturnValue({ mutateAppointments: vi.fn() }),
}));

vi.mock('./batch-change-appointment-statuses.resources', () => ({
  getActiveVisitsForPatient: vi.fn(),
}));

vi.mock('@openmrs/esm-patient-common-lib', async () => ({
  ...(await vi.importActual('@openmrs/esm-patient-common-lib')),
  fetchPersonInsurance: vi.fn(),
  fetchFreshPatientVitalStatus: vi.fn(),
  fetchVisitInsurance: vi.fn(),
  getPersonSisFinancingState: vi.fn(),
  getSisFinancingState: vi.fn(),
  safeCopyFinanciadorToVisit: vi.fn(),
}));

const mockUsePatient = vi.mocked(usePatient);
const mockFetchPersonInsurance = vi.mocked(fetchPersonInsurance);
const mockFetchFreshPatientVitalStatus = vi.mocked(fetchFreshPatientVitalStatus);
const mockUseSession = vi.mocked(useSession);
const mockUserHasAccess = vi.mocked(userHasAccess);
const mockChangeAppointmentStatus = vi.mocked(changeAppointmentStatus);
const mockEnsureAppointmentVisitLink = vi.mocked(ensureAppointmentVisitLink);
const mockGetActiveVisitsForPatient = vi.mocked(getActiveVisitsForPatient);
const mockGetAppointmentStatus = vi.mocked(getAppointmentStatus);
const mockLaunchWorkspace2 = vi.mocked(launchWorkspace2);
const mockNavigate = vi.mocked(navigate);
const mockShowSnackbar = vi.mocked(showSnackbar);
const mockUseConfig = vi.mocked(useConfig<ConfigObject>);
const mockFetchVisitInsurance = vi.mocked(fetchVisitInsurance);
const mockGetPersonSisFinancingState = vi.mocked(getPersonSisFinancingState);
const mockGetSisFinancingState = vi.mocked(getSisFinancingState);
const mockSafeCopyFinanciadorToVisit = vi.mocked(safeCopyFinanciadorToVisit);

const appointmentVisitAttributeTypeUuid = '193508ab-20c6-5291-9f23-0257335eaabd';
const requiredVisitTypeUuid = 'required-visit-type-uuid';

const appointment: Appointment = {
  uuid: '7cd38a6d-377e-491b-8284-b04cf8b8c6d8',
  appointmentNumber: '0000',
  patient: {
    identifier: '100GEJ',
    identifiers: [],
    name: 'John Wilson',
    uuid: '8673ee4f-e2ab-4077-ba55-4980f408773e',
    gender: 'M',
    age: '35',
  },
  service: {
    appointmentServiceId: 1,
    name: 'Outpatient',
    description: null,
    startTime: '',
    endTime: '',
    maxAppointmentsLimit: null,
    durationMins: null,
    location: {
      uuid: '8d6c993e-c2cc-11de-8d13-0010c6dffd0f',
    },
    uuid: 'e2ec9cf0-ec38-4d2b-af6c-59c82fa30b90',
    initialAppointmentStatus: 'Scheduled',
    creatorName: null,
  },
  provider: {
    uuid: 'f9badd80-ab76-11e2-9e96-0800200c9a66',
    person: {
      uuid: '24252571-dd5a-11e6-9d9c-0242ac150002',
      display: 'Dr James Cook',
    },
  },
  location: {
    name: 'HIV Clinic',
    uuid: '2131aff8-2e2a-480a-b7ab-4ac53250262b',
  },
  startDateTime: new Date().toISOString(),
  appointmentKind: AppointmentKind.WALKIN,
  status: AppointmentStatus.SCHEDULED,
  comments: 'Some comments',
  additionalInfo: null,
  providers: [{ uuid: '24252571-dd5a-11e6-9d9c-0242ac150002', display: 'Dr James Cook' }],
  recurring: false,
  voided: false,
  teleconsultationLink: null,
  extensions: {},
  endDateTime: null,
  dateAppointmentScheduled: null,
};

const appointmentArrivalRule: AppointmentArrivalRule = {
  appointmentServiceUuid: appointment.service.uuid,
  appointmentLocationUuid: appointment.location.uuid,
  arrivalPolicy: 'queue-optional',
  queueUuid: 'mapped-queue-uuid',
  queueLocationUuid: 'mapped-queue-location-uuid',
  requiredVisitTypeUuid,
};

const activeVisit = {
  patient: { uuid: appointment.patient.uuid },
  startDatetime: new Date().toISOString(),
  stopDatetime: null,
  uuid: 'test-visit-uuid',
  encounters: [],
  visitType: { uuid: requiredVisitTypeUuid, display: 'Facility Visit' },
  location: appointment.location,
};

const closeModal = vi.fn();
const mutateVisits = vi.fn();

const arrivalRuleMissingMessage = 'Falta la ruta de llegada para este servicio y UPSS. Avise a soporte.';

const expectedPatientChartUrl = (getDefaultsFromConfigSchema(configSchema) as ConfigObject).customPatientChartUrl;

function visitsResponse(visits: Array<typeof activeVisit>) {
  return { data: { results: visits } } as Awaited<ReturnType<typeof getActiveVisitsForPatient>>;
}

function renderModal(appointmentOverride: Appointment = appointment) {
  return render(
    <AppointmentArrivalModal
      appointment={appointmentOverride}
      patientUuid={appointmentOverride.patient.uuid}
      closeModal={closeModal}
      mutateVisits={mutateVisits}
    />,
  );
}

function getQueueButton() {
  return screen.getByRole('button', { name: /enviar a cola de espera/i });
}

function getTriageButton() {
  return screen.getByRole('button', { name: /enviar a triaje/i });
}

function getDirectButton() {
  return screen.getByRole('button', { name: /iniciar atención directamente/i });
}

function configureDirectArrivalRule() {
  mockUseConfig.mockReturnValue({
    ...getDefaultsFromConfigSchema(configSchema),
    appointmentArrivalRules: [
      {
        appointmentServiceUuid: appointment.service.uuid,
        appointmentLocationUuid: appointment.location.uuid,
        arrivalPolicy: 'direct',
        requiredVisitTypeUuid,
      },
    ],
    checkInButton: { enabled: true, showIfActiveVisit: true, customUrl: '' },
  });
}

describe('AppointmentArrivalModal', () => {
  beforeEach(() => {
    mockUserHasAccess.mockReturnValue(true);
    mockUseSession.mockReturnValue({
      user: { uuid: 'admission-user' },
    } as ReturnType<typeof useSession>);
    mockUsePatient.mockReturnValue({
      patient: { birthDate: '1990-01-01' },
      isLoading: false,
      error: null,
      patientUuid: 'patient-uuid',
    } as unknown as ReturnType<typeof usePatient>);
    vi.clearAllMocks();
    vi.mocked(assertArrivalPaymentAttributeConfigured).mockResolvedValue(undefined);
    vi.mocked(ensureArrivalPaymentSaved).mockResolvedValue(undefined);
    mockFetchFreshPatientVitalStatus.mockResolvedValue({ dead: false, deathDate: null, isDeceased: false });
    mockLaunchWorkspace2.mockResolvedValue(true);
    mockGetAppointmentStatus.mockResolvedValue(AppointmentStatus.SCHEDULED);
    mockEnsureAppointmentVisitLink.mockResolvedValue({ created: false });
    mockChangeAppointmentStatus.mockResolvedValue({ data: {} } as Awaited<ReturnType<typeof changeAppointmentStatus>>);
    mockGetActiveVisitsForPatient.mockResolvedValue(visitsResponse([]));
    mockFetchPersonInsurance.mockResolvedValue({
      insuranceTypeUuid: 'sis-uuid',
      insuranceCode: 'SIS-123',
      accreditationStatusUuid: 'active-status-uuid',
      accreditationCheckedAt: '2026-08-11T14:30:00.000-05:00',
      verificationMethod: 'siasis-adt',
    });
    mockGetPersonSisFinancingState.mockReturnValue('active');
    mockGetSisFinancingState.mockReturnValue('active');
    mockSafeCopyFinanciadorToVisit.mockResolvedValue({ ok: true, skipped: true, created: 0, updated: 0 });
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
      appointmentArrivalRules: [appointmentArrivalRule],
      checkInButton: { enabled: true, showIfActiveVisit: true, customUrl: '' },
    });
  });

  it('offers only queue arrival and Cancel for a queue-optional rule', () => {
    renderModal();

    expect(screen.getByText('John Wilson')).toBeInTheDocument();
    expect(screen.queryByText(/tras el triaje, pasa a la cola de atención/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /enviar a triaje/i })).not.toBeInTheDocument();
    expect(screen.getByText(/Outpatient/)).toBeInTheDocument();
    expect(screen.getByText(/UPSS: HIV Clinic/)).toBeInTheDocument();
    expect(getQueueButton()).toBeEnabled();
    expect(screen.queryByRole('button', { name: /iniciar atención directamente/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /cancelar/i })).toBeEnabled();
  });

  it.each(['queue', 'direct'] as const)(
    'includes confirmed non-SIS payment in the new visit payload for %s arrival',
    async (action) => {
      if (action === 'direct') configureDirectArrivalRule();
      mockFetchPersonInsurance.mockResolvedValue({
        insuranceTypeUuid: 'non-sis',
        insuranceCode: null,
        accreditationStatusUuid: null,
        accreditationCheckedAt: null,
        verificationMethod: null,
      });
      mockGetPersonSisFinancingState.mockReturnValue('notApplicable');
      renderModal();
      const getActionButton = action === 'queue' ? getQueueButton : getDirectButton;
      await userEvent.click(getActionButton());
      expect(mockLaunchWorkspace2).not.toHaveBeenCalled();
      expect(mockChangeAppointmentStatus).not.toHaveBeenCalled();
      await userEvent.click(screen.getByRole('checkbox', { name: /confirmo que/i }));
      await userEvent.click(getActionButton());
      const options = mockLaunchWorkspace2.mock.calls[0][1] as {
        additionalVisitAttributes: Array<{ attributeType: string; value: string }>;
        onBeforeVisitSave: () => Promise<boolean>;
        onVisitStarted: (visit: typeof activeVisit) => Promise<void>;
      };
      const payment = options.additionalVisitAttributes.find(
        ({ attributeType }) => attributeType !== appointmentVisitAttributeTypeUuid,
      );
      expect(JSON.parse(payment.value)).toMatchObject({
        confirmed: true,
        financingUuid: 'non-sis',
        confirmedBy: 'admission-user',
        appointmentUuid: appointment.uuid,
      });
      expect(await options.onBeforeVisitSave()).toBe(true);
      const error = new Error('Synthetic payment persistence failure');
      vi.mocked(ensureArrivalPaymentSaved).mockRejectedValueOnce(error);
      await expect(options.onVisitStarted(activeVisit)).rejects.toBe(error);
      expect(mockChangeAppointmentStatus).not.toHaveBeenCalled();
      mockFetchPersonInsurance.mockResolvedValue({
        insuranceTypeUuid: 'changed-financing',
        insuranceCode: null,
        accreditationStatusUuid: null,
        accreditationCheckedAt: null,
        verificationMethod: null,
      });
      expect(await options.onBeforeVisitSave()).toBe(false);
    },
  );

  it('blocks non-SIS arrival when the payment attribute is not configured', async () => {
    mockFetchPersonInsurance.mockResolvedValue({
      insuranceTypeUuid: 'non-sis',
      insuranceCode: null,
      accreditationStatusUuid: null,
      accreditationCheckedAt: null,
      verificationMethod: null,
    });
    mockGetPersonSisFinancingState.mockReturnValue('notApplicable');
    renderModal();
    await userEvent.click(getQueueButton());
    await userEvent.click(screen.getByRole('checkbox', { name: /confirmo que/i }));
    vi.mocked(assertArrivalPaymentAttributeConfigured).mockRejectedValueOnce(
      Object.assign(new Error('Missing attribute'), { code: 'ARRIVAL_PAYMENT_CONFIGURATION_MISSING' }),
    );
    await userEvent.click(getQueueButton());
    expect(mockLaunchWorkspace2).not.toHaveBeenCalled();
    expect(await screen.findByText(/No está configurado el registro de confirmación de pago/i)).toBeInTheDocument();
  });

  it('blocks arrival when the patient is already known to be deceased', () => {
    mockUsePatient.mockReturnValue({
      patient: {
        birthDate: '1990-01-01',
        deceasedDateTime: '2026-08-12T15:41:28.000Z',
      },
      isLoading: false,
      error: null,
      patientUuid: appointment.patient.uuid,
    } as unknown as ReturnType<typeof usePatient>);

    renderModal();

    expect(screen.getByRole('alert')).toHaveTextContent(/no se puede registrar la llegada de un paciente fallecido/i);
    expect(getQueueButton()).toBeDisabled();
    expect(screen.queryByRole('button', { name: /iniciar atención directamente/i })).not.toBeInTheDocument();
  });

  it('fresh-checks death status before starting arrival', async () => {
    const user = userEvent.setup();
    mockFetchFreshPatientVitalStatus.mockResolvedValueOnce({ dead: true, deathDate: null, isDeceased: true });

    renderModal();
    await user.click(getQueueButton());

    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(/no se puede registrar la llegada de un paciente fallecido/i),
    );
    expect(mockFetchFreshPatientVitalStatus).toHaveBeenCalledWith(appointment.patient.uuid);
    expect(mockLaunchWorkspace2).not.toHaveBeenCalled();
    expect(mockChangeAppointmentStatus).not.toHaveBeenCalled();
  });

  it.each([
    {
      action: 'queue' as const,
      activeVisits: [],
      expectedWorkspace: 'appointments-start-visit-workspace',
      label: 'new-visit queue',
    },
    {
      action: 'direct' as const,
      activeVisits: [],
      expectedWorkspace: 'appointments-start-visit-workspace',
      label: 'new direct visit',
    },
    {
      action: 'queue' as const,
      activeVisits: [activeVisit],
      expectedWorkspace: 'appointments-add-active-visit-to-queue-workspace',
      label: 'active-visit queue',
    },
  ])(
    'keeps the modal open when the $label workspace is not opened',
    async ({ action, activeVisits, expectedWorkspace }) => {
      if (action === 'direct') {
        configureDirectArrivalRule();
      }
      mockGetActiveVisitsForPatient.mockResolvedValue(visitsResponse(activeVisits));
      mockLaunchWorkspace2.mockResolvedValue(false);

      renderModal();
      const actionButton = action === 'queue' ? getQueueButton() : getDirectButton();
      await userEvent.click(actionButton);

      await waitFor(() => expect(mockLaunchWorkspace2).toHaveBeenCalledWith(expectedWorkspace, expect.anything()));
      expect(closeModal).not.toHaveBeenCalled();
      expect(screen.getByRole('heading', { name: /registrar llegada/i })).toBeInTheDocument();
      expect(actionButton).toBeEnabled();
    },
  );

  it('fails closed when the service and location have no arrival rule', () => {
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
      appointmentArrivalRules: [],
      checkInButton: { enabled: true, showIfActiveVisit: true, customUrl: '' },
    });

    renderModal();

    expect(screen.getByRole('alert')).toHaveTextContent(arrivalRuleMissingMessage);
    expect(closeModal).not.toHaveBeenCalled();
    expect(mockLaunchWorkspace2).not.toHaveBeenCalled();
    expect(mockChangeAppointmentStatus).not.toHaveBeenCalled();
    expect(mockShowSnackbar).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: /enviar a cola de espera/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /iniciar atención directamente/i })).not.toBeInTheDocument();
  });

  it('offers only direct care for a direct arrival rule', async () => {
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
      appointmentArrivalRules: [
        {
          appointmentServiceUuid: appointment.service.uuid,
          appointmentLocationUuid: appointment.location.uuid,
          arrivalPolicy: 'direct',
          requiredVisitTypeUuid,
        },
      ],
      checkInButton: { enabled: true, showIfActiveVisit: true, customUrl: '' },
    });

    renderModal();
    expect(screen.queryByRole('button', { name: /enviar a cola de espera/i })).not.toBeInTheDocument();
    await userEvent.click(getDirectButton());

    await waitFor(() =>
      expect(mockLaunchWorkspace2).toHaveBeenCalledWith('appointments-start-visit-workspace', expect.anything()),
    );
    expect(closeModal).toHaveBeenCalled();
  });

  it('offers only the queue for a queue-required arrival rule', () => {
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
      appointmentArrivalRules: [{ ...appointmentArrivalRule, arrivalPolicy: 'queue-required' }],
      checkInButton: { enabled: true, showIfActiveVisit: true, customUrl: '' },
    });

    renderModal();

    expect(getQueueButton()).toBeEnabled();
    expect(screen.queryByRole('button', { name: /iniciar atención directamente/i })).not.toBeInTheDocument();
  });

  it('fails closed with an inline error when multiple arrival rules match', () => {
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
      appointmentArrivalRules: [
        appointmentArrivalRule,
        {
          ...appointmentArrivalRule,
          queueUuid: 'second-queue-uuid',
          queueLocationUuid: 'second-queue-location-uuid',
        },
      ],
      checkInButton: { enabled: true, showIfActiveVisit: true, customUrl: '' },
    });

    renderModal();

    expect(screen.getByRole('alert')).toHaveTextContent('Hay varias rutas para este servicio y UPSS. Avise a soporte.');
    expect(screen.queryByRole('button', { name: /enviar a cola de espera/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /iniciar atención directamente/i })).not.toBeInTheDocument();
    expect(mockGetActiveVisitsForPatient).not.toHaveBeenCalled();
    expect(mockLaunchWorkspace2).not.toHaveBeenCalled();
    expect(closeModal).not.toHaveBeenCalled();
  });

  it('fails closed when the appointment has no location', () => {
    const legacyAppointment = {
      ...appointment,
      location: undefined,
    } as unknown as Appointment;

    renderModal(legacyAppointment);
    expect(screen.getByRole('alert')).toHaveTextContent('Corrija la UPSS de la cita antes de continuar.');
    expect(screen.queryByRole('button', { name: /enviar a cola de espera/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /iniciar atención directamente/i })).not.toBeInTheDocument();
    expect(mockLaunchWorkspace2).not.toHaveBeenCalled();
    expect(closeModal).not.toHaveBeenCalled();
  });

  it('adds an active visit to the queue and checks the appointment in after the queue entry is added', async () => {
    mockGetActiveVisitsForPatient.mockResolvedValue(visitsResponse([activeVisit]));

    renderModal();
    await userEvent.click(getQueueButton());

    expect(mockLaunchWorkspace2).toHaveBeenCalledWith(
      'appointments-add-active-visit-to-queue-workspace',
      expect.objectContaining({
        selectedPatientUuid: appointment.patient.uuid,
        activeVisit: expect.objectContaining({ uuid: 'test-visit-uuid' }),
        currentQueueLocationUuid: 'mapped-queue-location-uuid',
        currentServiceQueueUuid: 'mapped-queue-uuid',
        requestedUpssName: appointment.location.name,
        requiredVisitLocation: {
          uuid: appointment.location.uuid,
          display: appointment.location.name,
        },
        requiredVisitTypeUuid,
        onBeforeQueueEntrySave: expect.any(Function),
        onQueueEntryAdded: expect.any(Function),
      }),
    );
    expect(closeModal).toHaveBeenCalled();
    expect(mockChangeAppointmentStatus).not.toHaveBeenCalled();

    const launchOptions = mockLaunchWorkspace2.mock.calls[0][1] as {
      onQueueEntryAdded: () => Promise<void>;
    };
    await act(async () => launchOptions.onQueueEntryAdded());

    expect(mockChangeAppointmentStatus).toHaveBeenCalledWith('CheckedIn', appointment.uuid);
  });

  it('launches the start visit workspace with queue parameters when enqueuing without an active visit', async () => {
    renderModal();
    await userEvent.click(getQueueButton());

    expect(mockLaunchWorkspace2).toHaveBeenCalledWith(
      'appointments-start-visit-workspace',
      expect.objectContaining({
        patientUuid: appointment.patient.uuid,
        companionPersonRegistrationWorkspaceName: appointmentsCompanionPersonRegistrationWorkspace,
        companionPersonSearchWorkspaceName: appointmentsCompanionPersonSearchWorkspace,
        additionalVisitAttributes: [
          {
            attributeType: appointmentVisitAttributeTypeUuid,
            value: appointment.uuid,
          },
        ],
        visitPersistenceCorrelation: {
          attributeType: appointmentVisitAttributeTypeUuid,
          value: appointment.uuid,
        },
        currentQueueLocationUuid: appointmentArrivalRule.queueLocationUuid,
        currentServiceQueueUuid: appointmentArrivalRule.queueUuid,
        requestedUpssName: appointment.location.name,
        requiredVisitLocation: {
          uuid: appointment.location.uuid,
          display: appointment.location.name,
        },
        requiredVisitTypeUuid,
        openedFrom: 'appointments-check-in',
        workspaceTitle: 'Iniciar atención de la cita',
        workspaceDescription: 'Al confirmar, el paciente pasará a la cola seleccionada.',
        onVisitStarted: expect.any(Function),
      }),
    );
    expect(closeModal).toHaveBeenCalled();
    expect(mockChangeAppointmentStatus).not.toHaveBeenCalled();

    const launchOptions = mockLaunchWorkspace2.mock.calls[0][1] as {
      onVisitStarted: () => Promise<void>;
    };
    await act(async () => launchOptions.onVisitStarted());

    expect(mockChangeAppointmentStatus).toHaveBeenCalledWith(AppointmentStatus.CHECKEDIN, appointment.uuid);
  });

  it('does not check in when the patient is marked deceased while the arrival workspace is open', async () => {
    mockFetchFreshPatientVitalStatus
      .mockResolvedValueOnce({ dead: false, deathDate: null, isDeceased: false })
      .mockResolvedValueOnce({ dead: true, deathDate: null, isDeceased: true });

    renderModal();
    await userEvent.click(getQueueButton());

    const launchOptions = mockLaunchWorkspace2.mock.calls[0][1] as {
      onVisitStarted: () => Promise<void>;
    };
    await expect(launchOptions.onVisitStarted()).rejects.toMatchObject({
      code: 'DECEASED_PATIENT_ARRIVAL_BLOCKED',
    });

    expect(mockChangeAppointmentStatus).not.toHaveBeenCalled();
  });

  it('rechecks death immediately before changing appointment status', async () => {
    mockFetchFreshPatientVitalStatus
      .mockResolvedValueOnce({ dead: false, deathDate: null, isDeceased: false })
      .mockResolvedValueOnce({ dead: false, deathDate: null, isDeceased: false })
      .mockResolvedValueOnce({ dead: true, deathDate: null, isDeceased: true });

    renderModal();
    await userEvent.click(getQueueButton());

    const launchOptions = mockLaunchWorkspace2.mock.calls[0][1] as {
      onVisitStarted: () => Promise<void>;
    };
    await expect(launchOptions.onVisitStarted()).rejects.toMatchObject({
      code: 'DECEASED_PATIENT_ARRIVAL_BLOCKED',
    });

    expect(mockGetAppointmentStatus).toHaveBeenCalledTimes(2);
    expect(mockChangeAppointmentStatus).not.toHaveBeenCalled();
  });

  it('does not offer triage or a fallback queue for an incomplete triage route', () => {
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
      appointmentArrivalRules: [{ ...appointmentArrivalRule, requiresTriage: true }],
      triageRouting: { enabled: true, encounterTypeUuid: '', queueLocationUuid: '', queueUuid: '' },
    });
    renderModal();
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.queryByText(/tras el triaje, pasa a la cola de atención/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /enviar a (triaje|cola de espera)/i })).not.toBeInTheDocument();
  });

  it('routes an appointment arrival through the configured triage queue', async () => {
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
      appointmentArrivalRules: [{ ...appointmentArrivalRule, requiresTriage: true }],
      triageRouting: {
        enabled: true,
        encounterTypeUuid: 'triage-encounter-type-uuid',
        queueLocationUuid: 'triage-location-uuid',
        queueUuid: 'triage-queue-uuid',
      },
      checkInButton: { enabled: true, showIfActiveVisit: true, customUrl: '' },
    });

    renderModal();
    expect(screen.getByRole('button', { name: 'Cerrar' })).toBeEnabled();
    expect(screen.getByText(/tras el triaje, pasa a la cola de atención/i)).toBeVisible();
    expect(screen.queryByRole('button', { name: /enviar a cola de espera/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /iniciar atención directamente/i })).not.toBeInTheDocument();
    await userEvent.click(getTriageButton());

    expect(mockLaunchWorkspace2).toHaveBeenCalledWith(
      'appointments-start-visit-workspace',
      expect.objectContaining({
        currentQueueLocationUuid: 'triage-location-uuid',
        currentServiceQueueUuid: 'triage-queue-uuid',
        requestedUpssName: appointment.location.name,
        requireActiveSisFinancing: true,
        workspaceTitle: 'Confirmar llegada',
        workspaceDescription: 'El paciente pasará a la cola de triaje.',
      }),
    );
  });

  it('blocks triage when Admission has not defined the patient financing and offers a correction path', async () => {
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
      appointmentArrivalRules: [{ ...appointmentArrivalRule, requiresTriage: true }],
      triageRouting: {
        enabled: true,
        encounterTypeUuid: 'triage-encounter-type-uuid',
        queueLocationUuid: 'triage-location-uuid',
        queueUuid: 'triage-queue-uuid',
      },
      checkInButton: { enabled: true, showIfActiveVisit: true, customUrl: '' },
    });
    mockFetchPersonInsurance.mockResolvedValue({
      insuranceTypeUuid: null,
      insuranceCode: null,
      accreditationStatusUuid: null,
      accreditationCheckedAt: null,
      verificationMethod: null,
    });

    renderModal();
    await userEvent.click(getTriageButton());

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Registre el financiamiento en Admisión antes del triaje.',
    );
    expect(screen.queryByText(/tras el triaje, pasa a la cola de atención/i)).not.toBeInTheDocument();
    expect(mockLaunchWorkspace2).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Revisar financiamiento' }));
    expect(closeModal).toHaveBeenCalled();
    expect(mockNavigate).toHaveBeenCalledWith({
      to: expect.stringContaining(`/patient/${appointment.patient.uuid}/edit?focusSection=insurance&afterUrl=`),
    });
  });

  it('requires confirmed payment for non-SIS financing and persists it before allowing the active-visit queue', async () => {
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
      appointmentArrivalRules: [{ ...appointmentArrivalRule, requiresTriage: true }],
      triageRouting: {
        enabled: true,
        encounterTypeUuid: 'triage-encounter-type-uuid',
        queueLocationUuid: 'triage-location-uuid',
        queueUuid: 'triage-queue-uuid',
      },
      checkInButton: { enabled: true, showIfActiveVisit: true, customUrl: '' },
    });
    mockGetActiveVisitsForPatient.mockResolvedValue(visitsResponse([activeVisit]));
    mockFetchPersonInsurance.mockResolvedValue({
      insuranceTypeUuid: 'essalud-concept-uuid',
      insuranceCode: 'ESSALUD-123',
      accreditationStatusUuid: null,
      accreditationCheckedAt: null,
      verificationMethod: null,
    });
    mockFetchVisitInsurance.mockResolvedValue({
      financiadorUuid: 'essalud-concept-uuid',
      insuranceNumber: 'ESSALUD-123',
      accreditationStatusUuid: null,
      accreditationCheckedAt: null,
    });
    mockGetSisFinancingState.mockReturnValue('notApplicable');
    mockGetPersonSisFinancingState.mockReturnValue('notApplicable');

    renderModal();
    await userEvent.click(getTriageButton());

    expect(mockLaunchWorkspace2).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('checkbox', { name: /confirmo que/i }));
    await userEvent.click(getTriageButton());

    const launchOptions = mockLaunchWorkspace2.mock.calls[0][1] as {
      onBeforeQueueEntrySave: (visit: typeof activeVisit) => Promise<boolean>;
    };
    await expect(launchOptions.onBeforeQueueEntrySave(activeVisit)).resolves.toBe(true);
    expect(ensureArrivalPaymentSaved).toHaveBeenCalledWith(
      activeVisit.uuid,
      expect.any(String),
      expect.objectContaining({
        confirmed: true,
        financingUuid: 'essalud-concept-uuid',
        confirmedBy: 'admission-user',
        appointmentUuid: appointment.uuid,
      }),
    );
    expect(mockFetchPersonInsurance).toHaveBeenCalledWith(appointment.patient.uuid);
    expect(mockFetchVisitInsurance).toHaveBeenCalledWith(activeVisit.uuid);
    expect(mockEnsureAppointmentVisitLink).toHaveBeenCalledWith(
      activeVisit.uuid,
      appointment.uuid,
      appointmentVisitAttributeTypeUuid,
    );
  });

  it('blocks enqueuing with an active visit from another location', async () => {
    mockGetActiveVisitsForPatient.mockResolvedValue(
      visitsResponse([
        {
          ...activeVisit,
          location: { uuid: 'other-location', name: 'Otra sede' },
        },
      ]),
    );

    renderModal();
    await userEvent.click(getQueueButton());

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'La consulta activa es de otra UPSS o servicio. Revísela antes de continuar.',
    );
    expect(mockLaunchWorkspace2).not.toHaveBeenCalled();
    expect(mockEnsureAppointmentVisitLink).not.toHaveBeenCalled();
    expect(closeModal).not.toHaveBeenCalled();
  });

  it('blocks enqueuing with an incompatible active visit type', async () => {
    mockGetActiveVisitsForPatient.mockResolvedValue(
      visitsResponse([
        {
          ...activeVisit,
          visitType: { uuid: 'other-visit-type', display: 'Otro tipo' },
        },
      ]),
    );

    renderModal();
    await userEvent.click(getQueueButton());

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Revise el tipo de consulta. No corresponde al servicio de la cita.',
    );
    expect(mockLaunchWorkspace2).not.toHaveBeenCalled();
    expect(mockEnsureAppointmentVisitLink).not.toHaveBeenCalled();
  });

  it('rejects queue persistence when the active visit changes location while the workspace is open', async () => {
    mockGetActiveVisitsForPatient.mockResolvedValueOnce(visitsResponse([activeVisit])).mockResolvedValueOnce(
      visitsResponse([
        {
          ...activeVisit,
          location: { uuid: 'other-location', name: 'Otra' },
        },
      ]),
    );

    renderModal();
    await userEvent.click(getQueueButton());

    const launchOptions = mockLaunchWorkspace2.mock.calls[0][1] as {
      onBeforeQueueEntrySave: (visit: typeof activeVisit) => Promise<boolean>;
    };
    await expect(launchOptions.onBeforeQueueEntrySave(activeVisit)).resolves.toBe(false);
    expect(mockGetActiveVisitsForPatient).toHaveBeenCalledTimes(2);
    expect(mockEnsureAppointmentVisitLink).not.toHaveBeenCalled();
  });

  it('allows queue retry when the appointment was already checked in after a lost response', async () => {
    mockGetActiveVisitsForPatient.mockResolvedValue(visitsResponse([activeVisit]));
    mockGetAppointmentStatus
      .mockResolvedValueOnce(AppointmentStatus.SCHEDULED)
      .mockResolvedValueOnce(AppointmentStatus.CHECKEDIN);

    renderModal();
    await userEvent.click(getQueueButton());

    const launchOptions = mockLaunchWorkspace2.mock.calls[0][1] as {
      onBeforeQueueEntrySave: (visit: typeof activeVisit) => Promise<boolean>;
    };
    await expect(launchOptions.onBeforeQueueEntrySave(activeVisit)).resolves.toBe(true);
    expect(mockEnsureAppointmentVisitLink).toHaveBeenCalledWith(
      activeVisit.uuid,
      appointment.uuid,
      appointmentVisitAttributeTypeUuid,
    );
  });

  it('blocks queue persistence when the appointment status changes while the workspace is open', async () => {
    mockGetActiveVisitsForPatient.mockResolvedValue(visitsResponse([activeVisit]));
    mockGetAppointmentStatus
      .mockResolvedValueOnce(AppointmentStatus.SCHEDULED)
      .mockResolvedValueOnce(AppointmentStatus.CANCELLED);

    renderModal();
    await userEvent.click(getQueueButton());

    const launchOptions = mockLaunchWorkspace2.mock.calls[0][1] as {
      onBeforeQueueEntrySave: (visit: typeof activeVisit) => Promise<boolean>;
    };
    await expect(launchOptions.onBeforeQueueEntrySave(activeVisit)).resolves.toBe(false);
    expect(mockChangeAppointmentStatus).not.toHaveBeenCalled();
  });

  it('closes silently when the appointment is already checked in', async () => {
    mockGetAppointmentStatus.mockResolvedValue(AppointmentStatus.CHECKEDIN);

    renderModal();
    await userEvent.click(getQueueButton());

    await waitFor(() => expect(closeModal).toHaveBeenCalled());
    expect(mockLaunchWorkspace2).not.toHaveBeenCalled();
    expect(mockChangeAppointmentStatus).not.toHaveBeenCalled();
  });

  it('starts care directly by creating a visit without a queue entry and checking in', async () => {
    configureDirectArrivalRule();
    renderModal();
    await userEvent.click(getDirectButton());

    await waitFor(() =>
      expect(mockLaunchWorkspace2).toHaveBeenCalledWith(
        'appointments-start-visit-workspace',
        expect.objectContaining({
          patientUuid: appointment.patient.uuid,
          companionPersonRegistrationWorkspaceName: appointmentsCompanionPersonRegistrationWorkspace,
          companionPersonSearchWorkspaceName: appointmentsCompanionPersonSearchWorkspace,
          additionalVisitAttributes: [
            {
              attributeType: appointmentVisitAttributeTypeUuid,
              value: appointment.uuid,
            },
          ],
          visitPersistenceCorrelation: {
            attributeType: appointmentVisitAttributeTypeUuid,
            value: appointment.uuid,
          },
          requiredVisitLocation: {
            uuid: appointment.location.uuid,
            display: appointment.location.name,
          },
          requiredVisitTypeUuid,
          openedFrom: 'appointments-direct-start',
          workspaceTitle: 'Iniciar atención de la cita',
          workspaceDescription: 'Al confirmar, se iniciará la consulta sin pasar por la cola.',
          onVisitStarted: expect.any(Function),
        }),
      ),
    );

    const [, launchOptions] = mockLaunchWorkspace2.mock.calls[0] as [
      string,
      {
        currentServiceQueueUuid?: string;
        currentQueueLocationUuid?: string;
        onVisitStarted: () => Promise<void>;
      },
    ];
    expect(launchOptions.currentServiceQueueUuid).toBeUndefined();
    expect(launchOptions.currentQueueLocationUuid).toBeUndefined();
    expect(closeModal).toHaveBeenCalled();
    expect(mockChangeAppointmentStatus).not.toHaveBeenCalled();

    await act(async () => launchOptions.onVisitStarted());

    expect(mockChangeAppointmentStatus).toHaveBeenCalledWith(AppointmentStatus.CHECKEDIN, appointment.uuid);
    expect(mockNavigate).toHaveBeenCalledWith({
      to: expectedPatientChartUrl,
      templateParams: { patientUuid: appointment.patient.uuid },
    });
  });

  it('starts care directly by reusing the active visit and navigating to the patient chart', async () => {
    configureDirectArrivalRule();
    mockGetActiveVisitsForPatient.mockResolvedValue(visitsResponse([activeVisit]));

    renderModal();
    await userEvent.click(getDirectButton());

    await waitFor(() => expect(mockChangeAppointmentStatus).toHaveBeenCalledWith('CheckedIn', appointment.uuid));
    expect(mockEnsureAppointmentVisitLink).toHaveBeenCalledWith(
      activeVisit.uuid,
      appointment.uuid,
      appointmentVisitAttributeTypeUuid,
    );
    expect(mockLaunchWorkspace2).not.toHaveBeenCalled();
    expect(closeModal).toHaveBeenCalled();
    expect(mockNavigate).toHaveBeenCalledWith({
      to: expectedPatientChartUrl,
      templateParams: { patientUuid: appointment.patient.uuid },
    });
  });

  it('does not expose direct care or its access warning alongside the queue', () => {
    mockUserHasAccess.mockImplementation((privilege) => privilege !== clinicalChartPrivilege);

    renderModal();

    expect(getQueueButton()).toBeEnabled();
    expect(screen.queryByRole('button', { name: /iniciar atención directamente/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(mockChangeAppointmentStatus).not.toHaveBeenCalled();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('rejects triage queue persistence when the active visit does not have current SIS financing', async () => {
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
      appointmentArrivalRules: [{ ...appointmentArrivalRule, requiresTriage: true }],
      triageRouting: {
        enabled: true,
        encounterTypeUuid: 'triage-encounter-type-uuid',
        queueLocationUuid: 'triage-location-uuid',
        queueUuid: 'triage-queue-uuid',
      },
      checkInButton: { enabled: true, showIfActiveVisit: true, customUrl: '' },
    });
    mockGetActiveVisitsForPatient.mockResolvedValue(visitsResponse([activeVisit]));
    mockFetchVisitInsurance.mockResolvedValue({
      financiadorUuid: 'sis-uuid',
      insuranceNumber: 'SIS-123',
      accreditationStatusUuid: 'inactive-status-uuid',
      accreditationCheckedAt: '2026-08-11T14:30:00.000-05:00',
    });
    mockGetPersonSisFinancingState.mockReturnValue('active');
    mockGetSisFinancingState.mockReturnValue('inactive');

    renderModal();
    await userEvent.click(getTriageButton());

    const launchOptions = mockLaunchWorkspace2.mock.calls[0][1] as {
      onBeforeQueueEntrySave: (visit: typeof activeVisit) => Promise<boolean>;
    };
    await expect(launchOptions.onBeforeQueueEntrySave(activeVisit)).resolves.toBe(false);
    expect(mockFetchVisitInsurance).toHaveBeenCalledWith(activeVisit.uuid);
    expect(mockEnsureAppointmentVisitLink).not.toHaveBeenCalled();
    expect(mockShowSnackbar).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'No se pudo registrar la llegada',
        subtitle: 'No se confirmó el SIS. Revise la cobertura en Admisión o el pago en Caja.',
      }),
    );
  });

  it('allows an already funded triage visit when the optional person backfill is not authorized', async () => {
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
      appointmentArrivalRules: [{ ...appointmentArrivalRule, requiresTriage: true }],
      triageRouting: {
        enabled: true,
        encounterTypeUuid: 'triage-encounter-type-uuid',
        queueLocationUuid: 'triage-location-uuid',
        queueUuid: 'triage-queue-uuid',
      },
      checkInButton: { enabled: true, showIfActiveVisit: true, customUrl: '' },
    });
    mockGetActiveVisitsForPatient.mockResolvedValue(visitsResponse([activeVisit]));
    mockUserHasAccess.mockImplementation((privilege) => privilege !== 'Get People');
    mockSafeCopyFinanciadorToVisit.mockResolvedValue({ ok: false, error: { status: 403 } });
    mockFetchVisitInsurance.mockResolvedValue({
      financiadorUuid: 'sis-uuid',
      insuranceNumber: 'SIS-123',
      accreditationStatusUuid: 'active-status-uuid',
      accreditationCheckedAt: '2026-08-11T14:30:00.000-05:00',
    });
    mockGetSisFinancingState.mockReturnValue('active');

    renderModal();
    await userEvent.click(getTriageButton());

    const launchOptions = mockLaunchWorkspace2.mock.calls[0][1] as {
      onBeforeQueueEntrySave: (visit: typeof activeVisit) => Promise<boolean>;
    };
    await expect(launchOptions.onBeforeQueueEntrySave(activeVisit)).resolves.toBe(true);
    expect(mockSafeCopyFinanciadorToVisit).toHaveBeenCalledWith({
      patientUuid: appointment.patient.uuid,
      visitUuid: activeVisit.uuid,
      onlyFillMissing: true,
    });
    expect(mockFetchVisitInsurance).toHaveBeenCalledWith(activeVisit.uuid);
    expect(mockEnsureAppointmentVisitLink).toHaveBeenCalledWith(
      activeVisit.uuid,
      appointment.uuid,
      appointmentVisitAttributeTypeUuid,
    );
  });

  it('does not leave a direct-only arrival modal with only Cancel when patient chart access is missing', () => {
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
      appointmentArrivalRules: [
        {
          appointmentServiceUuid: appointment.service.uuid,
          appointmentLocationUuid: appointment.location.uuid,
          arrivalPolicy: 'direct',
          requiredVisitTypeUuid,
        },
      ],
      checkInButton: { enabled: true, showIfActiveVisit: true, customUrl: '' },
    });
    mockUserHasAccess.mockImplementation((privilege) => privilege !== clinicalChartPrivilege);

    renderModal();

    expect(getDirectButton()).toBeDisabled();
    expect(screen.getByRole('button', { name: /cancelar/i })).toBeEnabled();
    expect(screen.queryByRole('button', { name: /enviar a cola/i })).not.toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(/requiere acceso a la historia clínica/i);
  });

  it('blocks before reading visits when the operator cannot inspect active visits', async () => {
    configureDirectArrivalRule();
    mockUserHasAccess.mockImplementation((privilege) => privilege !== 'Get Visits');

    renderModal();
    await userEvent.click(getDirectButton());

    expect(await screen.findByText(/Solicite permiso para ver las consultas activas\./)).toBeInTheDocument();
    expect(mockGetActiveVisitsForPatient).not.toHaveBeenCalled();
    expect(mockLaunchWorkspace2).not.toHaveBeenCalled();
  });

  it('uses the StartVisit guard OR contract and does not require queue privileges for direct care', async () => {
    configureDirectArrivalRule();
    const directPrivileges = new Set([clinicalChartPrivilege, 'Get Visits', 'app:home.admision']);
    mockUserHasAccess.mockImplementation(
      (privilege) => typeof privilege === 'string' && directPrivileges.has(privilege),
    );

    renderModal();
    await waitFor(() => expect(getDirectButton()).toBeEnabled());
    await userEvent.click(getDirectButton());

    await waitFor(() =>
      expect(mockLaunchWorkspace2).toHaveBeenCalledWith('appointments-start-visit-workspace', expect.anything()),
    );
    expect(mockUserHasAccess).not.toHaveBeenCalledWith('Get Queue Entries', expect.anything());
    expect(mockUserHasAccess).not.toHaveBeenCalledWith('Manage Queue Entries', expect.anything());
  });

  it('blocks a new direct visit when none of the StartVisit creation capabilities is present', async () => {
    configureDirectArrivalRule();
    const directPrivileges = new Set([clinicalChartPrivilege, 'Get Visits']);
    mockUserHasAccess.mockImplementation(
      (privilege) => typeof privilege === 'string' && directPrivileges.has(privilege),
    );

    renderModal();
    await userEvent.click(getDirectButton());

    expect(await screen.findByText(/Solicite permiso para iniciar consultas\./)).toBeInTheDocument();
    expect(mockLaunchWorkspace2).not.toHaveBeenCalled();
  });

  it('blocks active-visit reuse before persistence when visit edit access is missing', async () => {
    configureDirectArrivalRule();
    mockGetActiveVisitsForPatient.mockResolvedValue(visitsResponse([activeVisit]));
    mockUserHasAccess.mockImplementation((privilege) => privilege !== 'Edit Visits');

    renderModal();
    await userEvent.click(getDirectButton());

    expect(
      await screen.findByText(/Solicite permiso para vincular la cita con la consulta activa\./),
    ).toBeInTheDocument();
    expect(mockEnsureAppointmentVisitLink).not.toHaveBeenCalled();
    expect(mockChangeAppointmentStatus).not.toHaveBeenCalled();
  });

  it('blocks queue arrival when a native queue-entry dependency is missing', async () => {
    mockUserHasAccess.mockImplementation((privilege) => privilege !== 'Manage Queue Entries');

    renderModal();

    expect(getQueueButton()).toBeDisabled();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Solicite a soporte permiso para registrar entradas en cola.',
    );
    expect(mockLaunchWorkspace2).not.toHaveBeenCalled();
    expect(mockChangeAppointmentStatus).not.toHaveBeenCalled();
  });

  it('reuses an active visit for queue arrival without requiring visit-creation authority', async () => {
    const queuePrivileges = new Set([
      'Get Patients',
      'Get Locations',
      'Get Visits',
      'Edit Visits',
      'Get Visit Attribute Types',
      'Get Queue Entries',
      'Get Queues',
      'Manage Queue Entries',
      clinicalChartPrivilege,
    ]);
    mockUserHasAccess.mockImplementation(
      (privilege) => typeof privilege === 'string' && queuePrivileges.has(privilege),
    );
    mockGetActiveVisitsForPatient.mockResolvedValue(visitsResponse([activeVisit]));

    renderModal();
    await waitFor(() => expect(getQueueButton()).toBeEnabled());
    await userEvent.click(getQueueButton());

    await waitFor(() =>
      expect(mockLaunchWorkspace2).toHaveBeenCalledWith(
        'appointments-add-active-visit-to-queue-workspace',
        expect.anything(),
      ),
    );
  });

  it('explains the companion block before opening the visit form for a minor without any companion path', async () => {
    configureDirectArrivalRule();
    mockUserHasAccess.mockImplementation((privilege) => {
      const privileges = Array.isArray(privilege) ? privilege : [privilege];
      return !privileges.some((item) =>
        ['Get People', 'app:opciones.registrarAcompanante', 'Add People'].includes(item),
      );
    });
    mockUsePatient.mockReturnValue({
      patient: { birthDate: dayjs().subtract(10, 'year').format('YYYY-MM-DD') },
      isLoading: false,
      error: null,
      patientUuid: 'patient-uuid',
    } as unknown as ReturnType<typeof usePatient>);
    mockGetActiveVisitsForPatient.mockResolvedValue(visitsResponse([]));

    renderModal();
    await userEvent.click(getDirectButton());

    expect(await screen.findByText(/el menor necesita un acompañante/i)).toBeInTheDocument();
    expect(mockLaunchWorkspace2).not.toHaveBeenCalled();
    expect(mockChangeAppointmentStatus).not.toHaveBeenCalled();
  });

  it('allows a minor arrival when the operator can search for a companion', async () => {
    mockUserHasAccess.mockImplementation((privilege) => {
      if (privilege === 'Get People') {
        return true;
      }
      if (privilege === 'app:opciones.registrarAcompanante' || privilege === 'Add People') {
        return false;
      }
      return true;
    });
    mockUsePatient.mockReturnValue({
      patient: { birthDate: dayjs().subtract(10, 'year').format('YYYY-MM-DD') },
      isLoading: false,
      error: null,
      patientUuid: 'patient-uuid',
    } as unknown as ReturnType<typeof usePatient>);

    renderModal();
    await userEvent.click(getQueueButton());

    await waitFor(() =>
      expect(mockLaunchWorkspace2).toHaveBeenCalledWith('appointments-start-visit-workspace', expect.anything()),
    );
    expect(closeModal).toHaveBeenCalled();
  });

  it('allows a minor arrival when the operator can register a companion but cannot search', async () => {
    configureDirectArrivalRule();
    mockUserHasAccess.mockImplementation((privilege) => {
      if (privilege === 'Get People') {
        return false;
      }
      if (privilege === 'app:opciones.registrarAcompanante' || privilege === 'Add People') {
        return true;
      }
      return true;
    });
    mockUsePatient.mockReturnValue({
      patient: { birthDate: dayjs().subtract(10, 'year').format('YYYY-MM-DD') },
      isLoading: false,
      error: null,
      patientUuid: 'patient-uuid',
    } as unknown as ReturnType<typeof usePatient>);

    renderModal();
    await userEvent.click(getDirectButton());

    await waitFor(() =>
      expect(mockLaunchWorkspace2).toHaveBeenCalledWith('appointments-start-visit-workspace', expect.anything()),
    );
    expect(closeModal).toHaveBeenCalled();
  });

  it('requires both registration privileges when search is unavailable', async () => {
    configureDirectArrivalRule();
    mockUserHasAccess.mockImplementation((privilege) => {
      if (privilege === 'Get People' || privilege === 'Add People') {
        return false;
      }
      return true;
    });
    mockUsePatient.mockReturnValue({
      patient: { birthDate: dayjs().subtract(10, 'year').format('YYYY-MM-DD') },
      isLoading: false,
      error: null,
      patientUuid: 'patient-uuid',
    } as unknown as ReturnType<typeof usePatient>);

    renderModal();
    await userEvent.click(getDirectButton());

    expect(await screen.findByText(/pida al personal autorizado que registre la llegada/i)).toBeInTheDocument();
    expect(mockLaunchWorkspace2).not.toHaveBeenCalled();
  });

  it('does not open the visit form while the patient age is loading', async () => {
    mockUsePatient.mockReturnValue({
      patient: undefined,
      isLoading: true,
      error: null,
      patientUuid: 'patient-uuid',
    } as unknown as ReturnType<typeof usePatient>);

    const { rerender } = renderModal();

    expect(screen.getByText(/verificando la edad del paciente/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /iniciar atención directamente/i })).not.toBeInTheDocument();
    expect(getQueueButton()).toBeDisabled();
    expect(screen.getByRole('button', { name: /cancelar/i })).toBeEnabled();
    expect(mockLaunchWorkspace2).not.toHaveBeenCalled();
    expect(closeModal).not.toHaveBeenCalled();

    mockUsePatient.mockReturnValue({
      patient: { birthDate: '1990-01-01' },
      isLoading: false,
      error: null,
      patientUuid: 'patient-uuid',
    } as unknown as ReturnType<typeof usePatient>);
    rerender(
      <AppointmentArrivalModal
        appointment={appointment}
        patientUuid={appointment.patient.uuid}
        closeModal={closeModal}
        mutateVisits={mutateVisits}
      />,
    );

    expect(screen.queryByText(/verificando la edad del paciente/i)).not.toBeInTheDocument();
    expect(getQueueButton()).toBeEnabled();
  });

  it('does not open the visit form when loading the patient fails', async () => {
    mockUsePatient.mockReturnValue({
      patient: undefined,
      isLoading: false,
      error: new Error('Patient request failed'),
      patientUuid: 'patient-uuid',
    } as unknown as ReturnType<typeof usePatient>);

    renderModal();
    await userEvent.click(getQueueButton());

    expect(await screen.findByText(/no se pudo verificar la edad del paciente/i)).toBeInTheDocument();
    expect(mockLaunchWorkspace2).not.toHaveBeenCalled();
    expect(closeModal).not.toHaveBeenCalled();
  });

  it('does not open the visit form when the patient has no valid birth date', async () => {
    configureDirectArrivalRule();
    mockUsePatient.mockReturnValue({
      patient: {},
      isLoading: false,
      error: null,
      patientUuid: 'patient-uuid',
    } as unknown as ReturnType<typeof usePatient>);

    renderModal();
    await userEvent.click(getDirectButton());

    expect(await screen.findByText(/no se pudo verificar la edad del paciente/i)).toBeInTheDocument();
    expect(mockLaunchWorkspace2).not.toHaveBeenCalled();
    expect(closeModal).not.toHaveBeenCalled();
  });

  it('reuses an active visit for a direct-only arrival rule', async () => {
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
      appointmentArrivalRules: [
        {
          appointmentServiceUuid: appointment.service.uuid,
          appointmentLocationUuid: appointment.location.uuid,
          arrivalPolicy: 'direct',
          requiredVisitTypeUuid,
        },
      ],
      checkInButton: { enabled: true, showIfActiveVisit: true, customUrl: '' },
    });
    mockGetActiveVisitsForPatient.mockResolvedValue(visitsResponse([activeVisit]));

    renderModal();
    await userEvent.click(getDirectButton());

    await waitFor(() => expect(mockChangeAppointmentStatus).toHaveBeenCalledWith('CheckedIn', appointment.uuid));
    expect(mockLaunchWorkspace2).not.toHaveBeenCalled();
    expect(mockNavigate).toHaveBeenCalled();
  });

  it('blocks starting care directly with an active visit from another location', async () => {
    configureDirectArrivalRule();
    mockGetActiveVisitsForPatient.mockResolvedValue(
      visitsResponse([
        {
          ...activeVisit,
          location: { uuid: 'other-location', name: 'Otra sede' },
        },
      ]),
    );

    renderModal();
    await userEvent.click(getDirectButton());

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'La consulta activa es de otra UPSS o servicio. Revísela antes de continuar.',
    );
    expect(mockChangeAppointmentStatus).not.toHaveBeenCalled();
    expect(mockNavigate).not.toHaveBeenCalled();
    expect(closeModal).not.toHaveBeenCalled();
  });

  describe('single submission of the arrival', () => {
    it('registers the arrival once when direct care is confirmed twice in the same tick', async () => {
      configureDirectArrivalRule();
      mockGetActiveVisitsForPatient.mockResolvedValue(visitsResponse([activeVisit]));
      renderModal();
      const directButton = getDirectButton();

      // Los dos clics llegan antes de que React renderice el botón deshabilitado.
      act(() => {
        directButton.click();
        directButton.click();
      });

      await waitFor(() => expect(closeModal).toHaveBeenCalled());
      expect(mockFetchPersonInsurance).toHaveBeenCalledTimes(1);
      expect(mockEnsureAppointmentVisitLink).toHaveBeenCalledTimes(1);
      expect(mockChangeAppointmentStatus).toHaveBeenCalledTimes(1);
      expect(mockChangeAppointmentStatus).toHaveBeenCalledWith(AppointmentStatus.CHECKEDIN, appointment.uuid);
      expect(closeModal).toHaveBeenCalledTimes(1);
    });

    it('opens one arrival form when the triage route is confirmed twice in the same tick', async () => {
      mockUseConfig.mockReturnValue({
        ...getDefaultsFromConfigSchema(configSchema),
        appointmentArrivalRules: [{ ...appointmentArrivalRule, requiresTriage: true }],
        triageRouting: {
          enabled: true,
          encounterTypeUuid: 'triage-encounter-type-uuid',
          queueLocationUuid: 'triage-location-uuid',
          queueUuid: 'triage-queue-uuid',
        },
        checkInButton: { enabled: true, showIfActiveVisit: true, customUrl: '' },
      });
      renderModal();
      const triageButton = getTriageButton();

      act(() => {
        triageButton.click();
        triageButton.click();
      });

      await waitFor(() => expect(closeModal).toHaveBeenCalled());
      expect(mockFetchPersonInsurance).toHaveBeenCalledTimes(1);
      expect(mockLaunchWorkspace2).toHaveBeenCalledTimes(1);
      expect(closeModal).toHaveBeenCalledTimes(1);
    });

    it('allows a retry after a failed attempt and after one that leaves the modal open', async () => {
      mockFetchFreshPatientVitalStatus.mockRejectedValueOnce(new Error('Synthetic network failure'));
      mockLaunchWorkspace2.mockResolvedValue(false);
      renderModal();

      await userEvent.click(getQueueButton());

      expect(await screen.findByRole('alert')).toHaveTextContent(/no se pudo registrar la llegada/i);
      expect(mockLaunchWorkspace2).not.toHaveBeenCalled();

      await waitFor(() => expect(getQueueButton()).toBeEnabled());
      await userEvent.click(getQueueButton());

      await waitFor(() => expect(mockLaunchWorkspace2).toHaveBeenCalledTimes(1));

      await waitFor(() => expect(getQueueButton()).toBeEnabled());
      await userEvent.click(getQueueButton());

      await waitFor(() => expect(mockLaunchWorkspace2).toHaveBeenCalledTimes(2));
      expect(closeModal).not.toHaveBeenCalled();
    });
  });
});
