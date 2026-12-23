import {
  type FetchResponse,
  getDefaultsFromConfigSchema,
  getUserFacingErrorMessage,
  openmrsFetch,
  showSnackbar,
  useConfig,
  useLocations,
  usePatient,
  userHasAccess,
  useSession,
} from '@openmrs/esm-framework';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import dayjs from 'dayjs';
import {
  mockProviders as baseProviders,
  mockUseAppointmentServiceData as baseServices,
  mockLocations,
  mockPatient,
  mockSession,
  renderWithSwr,
  waitForLoadingToFinish,
} from 'test-utils';

import { type ConfigObject, configSchema } from '../config-schema';
import {
  appointmentIssueDateEditPrivilege,
  appointmentNoteMaxLength,
  appointmentStartDateEditPrivilege,
} from '../constants';
import SelectedDateContext from '../hooks/selectedDateContext';
import { useProviders } from '../hooks/useProviders';
import { changeAppointmentStatus, getAppointmentStatus } from '../patient-appointments/patient-appointments.resource';
import { type Appointment, AppointmentKind, AppointmentStatus } from '../types';

import {
  assertPatientCanReceiveAppointment,
  DECEASED_PATIENT_APPOINTMENT_BLOCKED,
  saveAppointment,
} from './appointments-form.resource';
import AppointmentForm from './appointments-form.workspace';

const schedulingCategoryUuid = 'a0d4e64e-eb63-4271-bdf1-ffa10392c282';
const providerCategoryAttributeUuid = '3961cbdd-3240-4b70-99ca-5f63af488b15';
const mockUseAppointmentServiceData = baseServices.map((service) => ({
  ...service,
  speciality: { uuid: schedulingCategoryUuid },
}));
const mockProviders = {
  data: baseProviders.data.map((provider) => ({
    ...provider,
    attributes: [
      {
        uuid: 'category-' + provider.uuid,
        attributeType: { uuid: providerCategoryAttributeUuid },
        value: schedulingCategoryUuid,
      },
    ],
  })),
};

const defaultProps = {
  context: 'creating',
  closeWorkspace: vi.fn(),
  patientUuid: mockPatient.id,
  promptBeforeClosing: vi.fn(),
  closeWorkspaceWithSavedChanges: vi.fn(),
  setTitle: vi.fn(),
};

const mockOpenmrsFetch = vi.mocked(openmrsFetch);
const mockAssertPatientCanReceiveAppointment = vi.mocked(assertPatientCanReceiveAppointment);
const mockChangeAppointmentStatus = vi.mocked(changeAppointmentStatus);
const mockGetAppointmentStatus = vi.mocked(getAppointmentStatus);
const mockGetUserFacingErrorMessage = vi.mocked(getUserFacingErrorMessage);
const mockSaveAppointment = vi.mocked(saveAppointment);
const mockShowSnackbar = vi.mocked(showSnackbar);
const mockUseConfig = vi.mocked(useConfig<ConfigObject>);
const mockUseLocations = vi.mocked(useLocations);
const mockUsePatient = vi.mocked(usePatient);
const mockUseProviders = vi.mocked(useProviders);
const mockUseSession = vi.mocked(useSession);
const mockUserHasAccess = vi.mocked(userHasAccess);

async function selectLocationAndService(
  user: ReturnType<typeof userEvent.setup>,
  locationUuid = mockLocations.data.results[1].uuid,
  serviceUuid = mockUseAppointmentServiceData[0].uuid,
) {
  const locationSelect = screen.getByRole('combobox', { name: /select a UPSS/i }) as HTMLSelectElement;
  if (!locationSelect.disabled && locationSelect.value !== locationUuid) {
    await user.selectOptions(locationSelect, locationUuid);
  }
  const serviceSelect = screen.getByRole('combobox', { name: /select a service/i });
  await waitFor(() => expect(serviceSelect).toBeEnabled());
  await waitFor(() =>
    expect(screen.getByRole('option', { name: mockUseAppointmentServiceData[0].name })).toBeInTheDocument(),
  );
  await user.selectOptions(serviceSelect, serviceUuid);
}

async function enableResponsibleProvider(user: ReturnType<typeof userEvent.setup>) {
  const providerSwitch = screen.getByRole('switch', { name: /responsible provider/i });
  if (providerSwitch.getAttribute('aria-checked') !== 'true') {
    await user.click(providerSwitch);
  }
}

async function fillRequiredAppointmentFields(user: ReturnType<typeof userEvent.setup>, allDay = false) {
  const locationSelect = screen.getByRole('combobox', { name: /select a UPSS/i }) as HTMLSelectElement;
  if (!locationSelect.value) {
    await selectLocationAndService(user);
  } else {
    await user.selectOptions(screen.getByRole('combobox', { name: /select a service/i }), [
      mockUseAppointmentServiceData[0].uuid,
    ]);
  }
  await user.selectOptions(screen.getByRole('combobox', { name: /select the type of appointment/i }), ['Scheduled']);
  await enableResponsibleProvider(user);
  await user.selectOptions(screen.getByRole('combobox', { name: /select a provider/i }), mockProviders.data[0].uuid);

  if (allDay) {
    await user.click(screen.getByLabelText(/all day/i));
    return;
  }

  const durationInput = screen.getByRole('spinbutton', { name: /duration/i });
  await user.clear(durationInput);
  await user.type(durationInput, '15');

  await user.type(screen.getByRole('textbox', { name: /time/i }), '09:30');
  await user.tab();
  await user.selectOptions(screen.getByRole('combobox', { name: /time/i }), 'AM');
}

function makeEditableAppointment(): Appointment {
  return {
    uuid: 'appointment-uuid',
    appointmentNumber: '0000',
    patient: {
      identifier: '100GEJ',
      identifiers: [],
      name: 'John Wilson',
      uuid: mockPatient.id,
    },
    service: {
      appointmentServiceId: 1,
      creatorName: '',
      description: '',
      durationMins: 15,
      endTime: '',
      initialAppointmentStatus: AppointmentStatus.SCHEDULED,
      location: { uuid: 'service-location-uuid' },
      maxAppointmentsLimit: null,
      name: 'Outpatient',
      speciality: { uuid: schedulingCategoryUuid },
      startTime: '',
      uuid: 'e2ec9cf0-ec38-4d2b-af6c-59c82fa30b90',
    },
    provider: { uuid: 'f9badd80-ab76-11e2-9e96-0800200c9a66' },
    providers: [{ uuid: 'f9badd80-ab76-11e2-9e96-0800200c9a66', response: 'ACCEPTED' }],
    location: { name: 'Inpatient Ward', uuid: 'b1a8b05e-3542-4037-bbd3-998ee9c40574' },
    startDateTime: new Date(Date.now() + 86_400_000).toISOString(),
    endDateTime: new Date(Date.now() + 86_400_000 + 30 * 60_000).toISOString(),
    dateAppointmentScheduled: new Date().toISOString(),
    appointmentKind: AppointmentKind.SCHEDULED,
    status: AppointmentStatus.SCHEDULED,
    comments: 'Existing appointment',
    recurring: false,
    voided: false,
    extensions: {},
    teleconsultationLink: null,
  };
}

vi.mock('./appointments-form.resource', async () => ({
  ...(await vi.importActual('./appointments-form.resource')),
  assertPatientCanReceiveAppointment: vi.fn(),
  saveAppointment: vi.fn(),
}));

vi.mock('../hooks/useProviders', async () => ({
  ...(await vi.importActual('../hooks/useProviders')),
  useProviders: vi.fn(),
}));

vi.mock('../patient-appointments/patient-appointments.resource', async () => ({
  ...(await vi.importActual('../patient-appointments/patient-appointments.resource')),
  changeAppointmentStatus: vi.fn(),
  getAppointmentStatus: vi.fn(),
}));

vi.mock('../workload/workload.resource', async () => ({
  ...(await vi.importActual('../workload/workload.resource')),
  getMonthlyCalendarDistribution: vi.fn(),
  useAppointmentSummary: vi.fn(),
  useCalendarDistribution: vi.fn(),
  useMonthlyCalendarDistribution: vi.fn().mockReturnValue([]),
  useMonthlyAppointmentSummary: vi.fn().mockReturnValue([]),
}));

describe('AppointmentForm', () => {
  afterEach(() => vi.unstubAllEnvs());

  const dateTimeRegex = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3}Z|[+-]\d{2}:\d{2})$/;

  beforeEach(() => {
    vi.clearAllMocks();
    mockAssertPatientCanReceiveAppointment.mockResolvedValue(undefined);
    mockSaveAppointment.mockResolvedValue({} as FetchResponse<unknown>);
    mockOpenmrsFetch.mockResolvedValue({ data: {} } as FetchResponse<unknown>);
    mockGetAppointmentStatus.mockResolvedValue(AppointmentStatus.SCHEDULED);
    mockChangeAppointmentStatus.mockResolvedValue({} as Awaited<ReturnType<typeof changeAppointmentStatus>>);
    mockGetUserFacingErrorMessage.mockImplementation((error, fallback, options) => {
      const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined;
      return code != null ? (options.codeMessages?.[code as string] ?? fallback) : fallback;
    });
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
      appointmentTypes: ['Scheduled', 'WalkIn'],
    });
    mockUsePatient.mockReturnValue({
      error: null,
      isLoading: false,
      patient: { id: mockPatient.uuid, gender: 'male' } as fhir4.Patient,
      patientUuid: mockPatient.uuid,
    });
    mockUseLocations.mockReturnValue(mockLocations.data.results);
    mockUseSession.mockReturnValue(mockSession.data);
    mockUserHasAccess.mockReturnValue(false);
    mockUseProviders.mockReturnValue({
      providers: mockProviders.data,
      isLoading: false,
      error: null,
      isValidating: false,
    });
  });

  it('renders the appointments form', async () => {
    mockOpenmrsFetch.mockResolvedValue(mockUseAppointmentServiceData as unknown as FetchResponse);

    renderWithSwr(<AppointmentForm {...defaultProps} />);

    await waitForLoadingToFinish();

    expect(screen.getByLabelText(/select a UPSS/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/select a service/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/select the type of appointment/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/write an additional note/i)).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/write any additional points here/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/write an additional note/i)).toHaveAttribute(
      'maxlength',
      appointmentNoteMaxLength.toString(),
    );
    expect(screen.getByText(`0/${appointmentNoteMaxLength}`)).toBeInTheDocument();
    expect(screen.getAllByDisplayValue(/\d{2}\/\d{2}\/\d{4}/).length).toBeGreaterThan(0);
    expect(screen.getByLabelText(/date appointment issued/i)).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /mosoriot/i })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /inpatient ward/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/date appointment issued/i)).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /^am$/i })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /^pm$/i })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /choose appointment type/i })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /^programada presencial$/i })).toHaveValue('Scheduled');
    expect(screen.getByRole('option', { name: /no programada presencial/i })).toHaveValue('WalkIn');
    expect(screen.getByLabelText(/date appointment issued/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/is this a recurring appointment/i)).not.toBeInTheDocument();

    expect(screen.getByRole('textbox', { name: /time/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /discard/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /save and close/i })).toBeInTheDocument();
  });

  it('does not render appointment creation controls for a deceased patient', async () => {
    mockOpenmrsFetch.mockResolvedValue(mockUseAppointmentServiceData as unknown as FetchResponse);
    mockUsePatient.mockReturnValue({
      error: null,
      isLoading: false,
      patient: {
        id: mockPatient.uuid,
        gender: 'male',
        deceasedDateTime: '2026-08-12T15:41:28.000Z',
      } as fhir4.Patient,
      patientUuid: mockPatient.uuid,
    });

    renderWithSwr(<AppointmentForm {...defaultProps} />);
    await waitForLoadingToFinish();

    expect(screen.getByText(/appointments cannot be created for a deceased patient/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/select a UPSS/i)).not.toBeInTheDocument();
  });

  it('hides all-day scheduling while keeping time and duration', async () => {
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
      allowAllDayAppointments: false,
      appointmentTypes: ['Scheduled', 'WalkIn'],
    });
    mockOpenmrsFetch.mockResolvedValue(mockUseAppointmentServiceData as unknown as FetchResponse);

    renderWithSwr(<AppointmentForm {...defaultProps} />);

    await waitForLoadingToFinish();

    expect(screen.queryByLabelText(/all day/i)).not.toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /time/i })).toBeInTheDocument();
    expect(screen.getByRole('spinbutton', { name: /duration/i })).toBeInTheDocument();
  });

  it('reports validation errors in a global notification like patient registration', async () => {
    const user = userEvent.setup();
    mockOpenmrsFetch.mockResolvedValue(mockUseAppointmentServiceData as unknown as FetchResponse);

    renderWithSwr(<AppointmentForm {...defaultProps} />);
    await waitForLoadingToFinish();
    await user.click(screen.getByRole('button', { name: /save and close/i }));

    await waitFor(() =>
      expect(mockShowSnackbar).toHaveBeenCalledWith(
        expect.objectContaining({
          isLowContrast: true,
          kind: 'warning',
          title: 'The following fields have errors:',
          subtitle: expect.anything(),
        }),
      ),
    );
    const notification = mockShowSnackbar.mock.calls.at(-1)?.[0];
    expect(JSON.stringify(notification?.subtitle)).toContain('UPSS');
    expect(JSON.stringify(notification?.subtitle)).toContain('serviceRequired');
    expect(screen.queryByText('Revise los campos marcados')).not.toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: /select a UPSS/i })).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('locationRequired')).toBeInTheDocument();
    expect(mockSaveAppointment).not.toHaveBeenCalled();
  });

  it('defaults the duration to 30 minutes for a new appointment, even after picking a service without durationMins', async () => {
    const user = userEvent.setup();

    // MINSA services come back without a durationMins, so the fallback must hold.
    const servicesWithoutDuration = [
      { uuid: 'svc-no-duration-uuid', name: 'Atención ambulatoria por enfermera(o)', durationMins: null },
    ];
    mockOpenmrsFetch.mockResolvedValue({ data: servicesWithoutDuration } as unknown as FetchResponse);

    renderWithSwr(<AppointmentForm {...defaultProps} />);

    await waitForLoadingToFinish();

    const durationInput = screen.getByRole('spinbutton', { name: /duration/i });
    expect(durationInput).toHaveValue(30);

    // Picking a service whose durationMins is null keeps the 30-minute fallback.
    await user.selectOptions(screen.getByRole('combobox', { name: /select a UPSS/i }), [
      mockLocations.data.results[1].uuid,
    ]);
    await user.selectOptions(screen.getByRole('combobox', { name: /select a service/i }), [
      servicesWithoutDuration[0].uuid,
    ]);
    expect(durationInput).toHaveValue(30);
  });

  it('accepts an appointment note at the backend limit of 255 characters', async () => {
    const user = userEvent.setup();
    const noteAtLimit = 'a'.repeat(appointmentNoteMaxLength);
    mockOpenmrsFetch.mockResolvedValue({ data: mockUseAppointmentServiceData } as unknown as FetchResponse);
    mockSaveAppointment.mockResolvedValue({ status: 201 } as FetchResponse);

    renderWithSwr(<AppointmentForm {...defaultProps} />);

    await waitForLoadingToFinish();
    fireEvent.change(screen.getByLabelText(/write an additional note/i), { target: { value: noteAtLimit } });
    await fillRequiredAppointmentFields(user);
    await user.click(screen.getByRole('button', { name: /save and close/i }));

    await waitFor(() => expect(mockSaveAppointment).toHaveBeenCalledTimes(1));
    expect(mockSaveAppointment).toHaveBeenCalledWith(
      expect.objectContaining({ comments: noteAtLimit }),
      expect.anything(),
    );
  });

  it('prevents entering more than 255 characters and keeps the counter at the backend limit', async () => {
    const user = userEvent.setup();
    mockOpenmrsFetch.mockResolvedValue({ data: mockUseAppointmentServiceData } as unknown as FetchResponse);

    renderWithSwr(<AppointmentForm {...defaultProps} />);

    await waitForLoadingToFinish();
    const noteInput = screen.getByLabelText(/write an additional note/i);
    await user.click(noteInput);
    await user.paste('a'.repeat(appointmentNoteMaxLength + 1));

    expect(noteInput).toHaveValue('a'.repeat(appointmentNoteMaxLength));
    expect(screen.getByText(`${appointmentNoteMaxLength}/${appointmentNoteMaxLength}`)).toBeInTheDocument();
  });

  it('requires the UPSS first and only exposes services configured for it', async () => {
    const user = userEvent.setup();
    const serviceLocation = mockLocations.data.results.at(1);
    const baseService = mockUseAppointmentServiceData.at(0);
    if (!serviceLocation || !baseService) {
      throw new Error('Appointment service and operational location fixtures are required');
    }
    const service = {
      ...baseService,
      location: serviceLocation,
    };
    mockOpenmrsFetch.mockResolvedValue({ data: [service] } as unknown as FetchResponse);

    renderWithSwr(<AppointmentForm {...defaultProps} />);

    await waitForLoadingToFinish();

    const locationSelect = screen.getByRole('combobox', { name: /select a UPSS/i });
    const serviceSelect = screen.getByRole('combobox', { name: /select a service/i });
    expect(locationSelect).toHaveValue('');
    expect(locationSelect).not.toHaveValue(mockSession.data.sessionLocation.uuid);
    expect(serviceSelect).toBeDisabled();
    expect(screen.queryByRole('option', { name: service.name })).not.toBeInTheDocument();

    await user.selectOptions(locationSelect, serviceLocation.uuid);

    expect(locationSelect).toHaveValue(serviceLocation.uuid);
    expect(locationSelect).toBeEnabled();
    expect(serviceSelect).toBeEnabled();
    expect(screen.getByRole('option', { name: service.name })).toHaveValue(service.uuid);
  });

  it('does not validate dependent fields while completing the form before submitting', async () => {
    const user = userEvent.setup();
    const serviceLocation = mockLocations.data.results.at(1);
    const baseService = mockUseAppointmentServiceData.at(0);
    if (!serviceLocation || !baseService) {
      throw new Error('Appointment service and operational location fixtures are required');
    }
    mockOpenmrsFetch.mockResolvedValue({
      data: [{ ...baseService, location: serviceLocation }],
    } as unknown as FetchResponse);

    renderWithSwr(<AppointmentForm {...defaultProps} />);
    await waitForLoadingToFinish();

    await user.selectOptions(screen.getByRole('combobox', { name: /select a UPSS/i }), serviceLocation.uuid);
    expect(screen.getByRole('combobox', { name: /select a service/i })).toBeEnabled();

    await user.selectOptions(screen.getByRole('combobox', { name: /select a service/i }), baseService.uuid);
    await user.selectOptions(screen.getByRole('combobox', { name: /select the type of appointment/i }), ['WalkIn']);

    expect(screen.queryByText('serviceRequired')).not.toBeInTheDocument();
    expect(screen.queryByText('providerRequired')).not.toBeInTheDocument();
    expect(mockShowSnackbar).not.toHaveBeenCalled();
  });

  it('uses service UUIDs and filters duplicate service names by UPSS', async () => {
    const user = userEvent.setup();
    const firstLocation = mockLocations.data.results.at(0);
    const secondLocation = mockLocations.data.results.at(1);
    const baseService = mockUseAppointmentServiceData.at(0);
    if (!firstLocation || !secondLocation || !baseService) {
      throw new Error('Appointment service and operational location fixtures are required');
    }
    const servicesWithDuplicateNames = [
      { ...baseService, uuid: 'service-a-uuid', name: 'Consulta', location: firstLocation },
      { ...baseService, uuid: 'service-b-uuid', name: 'Consulta', location: secondLocation },
    ];
    mockOpenmrsFetch.mockResolvedValue({ data: servicesWithDuplicateNames } as unknown as FetchResponse);

    renderWithSwr(<AppointmentForm {...defaultProps} />);

    await waitForLoadingToFinish();

    const locationSelect = screen.getByRole('combobox', { name: /select a UPSS/i });
    const serviceSelect = screen.getByRole('combobox', { name: /select a service/i });
    await user.selectOptions(locationSelect, firstLocation.uuid);

    expect(screen.getAllByRole('option', { name: 'Consulta' })).toHaveLength(1);
    expect(screen.getByRole('option', { name: 'Consulta' })).toHaveValue('service-a-uuid');

    await user.selectOptions(serviceSelect, 'service-a-uuid');
    await user.selectOptions(locationSelect, secondLocation.uuid);

    expect(serviceSelect).toHaveValue('');
    expect(screen.getAllByRole('option', { name: 'Consulta' })).toHaveLength(1);
    expect(screen.getByRole('option', { name: 'Consulta' })).toHaveValue('service-b-uuid');
    expect(locationSelect).toHaveValue(secondLocation.uuid);
    expect(locationSelect).toBeEnabled();
  });

  it('saves only when the configured service-UPSS pair has one exact care route', async () => {
    const user = userEvent.setup();
    const serviceLocation = mockLocations.data.results.at(1);
    const baseService = mockUseAppointmentServiceData.at(0);
    if (!serviceLocation || !baseService) {
      throw new Error('Appointment service and operational location fixtures are required');
    }
    const routedService = { ...baseService, location: serviceLocation };
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
      appointmentTypes: ['Scheduled', 'WalkIn'],
      careRoutingContractVersion: 'test-contract',
      appointmentArrivalRules: [
        {
          appointmentServiceUuid: routedService.uuid,
          appointmentLocationUuid: serviceLocation.uuid,
          arrivalPolicy: 'direct',
          requiredVisitTypeUuid: 'visit-type-uuid',
        },
      ],
    });
    mockOpenmrsFetch.mockResolvedValue({ data: [routedService] } as unknown as FetchResponse);
    mockSaveAppointment.mockResolvedValue({ status: 201 } as FetchResponse);

    renderWithSwr(<AppointmentForm {...defaultProps} />);

    await waitForLoadingToFinish();
    expect(screen.getByRole('option', { name: serviceLocation.display })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: mockLocations.data.results[0].display })).not.toBeInTheDocument();
    await fillRequiredAppointmentFields(user);

    const locationSelect = screen.getByRole('combobox', { name: /select a UPSS/i });
    expect(locationSelect).toHaveValue(serviceLocation.uuid);
    expect(locationSelect).toBeEnabled();

    await user.click(screen.getByRole('button', { name: /save and close/i }));

    await waitFor(() => expect(mockSaveAppointment).toHaveBeenCalledTimes(1));
    expect(mockSaveAppointment).toHaveBeenCalledWith(
      expect.objectContaining({
        locationUuid: serviceLocation.uuid,
        serviceUuid: routedService.uuid,
      }),
      expect.anything(),
    );
  });

  it('fails closed before saving when the service-UPSS care route is missing', async () => {
    const user = userEvent.setup();
    const serviceLocation = mockLocations.data.results.at(1);
    const baseService = mockUseAppointmentServiceData.at(0);
    if (!serviceLocation || !baseService) {
      throw new Error('Appointment service and operational location fixtures are required');
    }
    const unroutedService = { ...baseService, location: serviceLocation };
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
      appointmentTypes: ['Scheduled', 'WalkIn'],
      careRoutingContractVersion: 'test-contract',
      appointmentArrivalRules: [],
    });
    mockOpenmrsFetch.mockResolvedValue({ data: [unroutedService] } as unknown as FetchResponse);

    renderWithSwr(<AppointmentForm {...defaultProps} />);

    await waitForLoadingToFinish();
    await fillRequiredAppointmentFields(user);
    await user.click(screen.getByRole('button', { name: /save and close/i }));

    expect(
      await screen.findAllByText(
        /No care route is configured for the selected service and UPSS. Contact an administrator before scheduling./,
      ),
    ).not.toHaveLength(0);
    expect(mockSaveAppointment).not.toHaveBeenCalled();
  });

  it('clears the service and revalidates the care route when the UPSS changes', async () => {
    const user = userEvent.setup();
    const firstLocation = mockLocations.data.results.at(0);
    const secondLocation = mockLocations.data.results.at(1);
    const baseService = mockUseAppointmentServiceData.at(0);
    if (!firstLocation || !secondLocation || !baseService) {
      throw new Error('Appointment service and operational location fixtures are required');
    }
    const unroutedService = { ...baseService, location: firstLocation };
    const routedService = {
      ...baseService,
      uuid: 'routed-service-uuid',
      name: 'Routed service',
      location: secondLocation,
    };
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
      appointmentTypes: ['Scheduled', 'WalkIn'],
      careRoutingContractVersion: 'test-contract',
      appointmentArrivalRules: [
        {
          appointmentServiceUuid: routedService.uuid,
          appointmentLocationUuid: secondLocation.uuid,
          arrivalPolicy: 'direct',
          requiredVisitTypeUuid: 'visit-type-uuid',
        },
      ],
    });
    mockOpenmrsFetch.mockResolvedValue({ data: [unroutedService, routedService] } as unknown as FetchResponse);
    mockSaveAppointment.mockResolvedValue({ status: 201 } as FetchResponse);

    renderWithSwr(<AppointmentForm {...defaultProps} />);

    await waitForLoadingToFinish();
    await user.selectOptions(screen.getByRole('combobox', { name: /select a UPSS/i }), firstLocation.uuid);
    await user.selectOptions(screen.getByRole('combobox', { name: /select a service/i }), unroutedService.uuid);
    await user.selectOptions(screen.getByRole('combobox', { name: /select the type of appointment/i }), ['Scheduled']);
    await enableResponsibleProvider(user);
    await user.selectOptions(screen.getByRole('combobox', { name: /select a provider/i }), mockProviders.data[0].uuid);
    await user.click(screen.getByRole('button', { name: /save and close/i }));

    expect(
      await screen.findAllByText(
        /No care route is configured for the selected service and UPSS. Contact an administrator before scheduling./,
      ),
    ).not.toHaveLength(0);

    const locationSelect = screen.getByRole('combobox', { name: /select a UPSS/i });
    await user.selectOptions(locationSelect, secondLocation.uuid);
    expect(screen.getByRole('combobox', { name: /select a service/i })).toHaveValue('');
    await user.selectOptions(screen.getByRole('combobox', { name: /select a service/i }), routedService.uuid);

    expect(locationSelect).toHaveValue(secondLocation.uuid);
    expect(locationSelect).toBeEnabled();
    await waitFor(() =>
      expect(
        screen.queryAllByText(
          /No care route is configured for the selected service and UPSS. Contact an administrator before scheduling./,
        ),
      ).toHaveLength(0),
    );

    expect(screen.getByRole('combobox', { name: /select a service/i })).toHaveValue(routedService.uuid);
  });

  it('requires an incompatible existing appointment to be repaired before editing', async () => {
    const user = userEvent.setup();
    const configuredLocation = mockLocations.data.results.at(0);
    const staleLocation = mockLocations.data.results.at(1);
    if (!configuredLocation || !staleLocation) {
      throw new Error('Appointment service and operational location fixtures are required');
    }
    const routedService = { ...makeEditableAppointment().service, location: configuredLocation };
    const appointment: Appointment = {
      ...makeEditableAppointment(),
      service: routedService,
      location: {
        name: staleLocation.display ?? staleLocation.name ?? 'Stale UPSS',
        uuid: staleLocation.uuid,
      },
    };
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
      appointmentTypes: ['Scheduled', 'WalkIn'],
      careRoutingContractVersion: 'test-contract',
      appointmentArrivalRules: [
        {
          appointmentServiceUuid: routedService.uuid,
          appointmentLocationUuid: configuredLocation.uuid,
          arrivalPolicy: 'direct',
          requiredVisitTypeUuid: 'visit-type-uuid',
        },
      ],
    });
    mockOpenmrsFetch.mockResolvedValue({ data: [routedService] } as unknown as FetchResponse);

    renderWithSwr(<AppointmentForm {...defaultProps} context="editing" appointment={appointment} />);

    await waitForLoadingToFinish();
    const locationSelect = screen.getByRole('combobox', { name: /select a UPSS/i });
    expect(locationSelect).toBeEnabled();

    await user.click(screen.getByRole('button', { name: /save and close/i }));

    expect(
      await screen.findAllByText(
        /The selected service is no longer available for this patient or UPSS. Select another service./,
      ),
    ).not.toHaveLength(0);
    expect(mockSaveAppointment).not.toHaveBeenCalled();

    await user.selectOptions(locationSelect, configuredLocation.uuid);
    expect(locationSelect).toHaveValue(configuredLocation.uuid);
    expect(locationSelect).toBeEnabled();
    await user.selectOptions(screen.getByRole('combobox', { name: /select a service/i }), routedService.uuid);
    expect(screen.getByRole('combobox', { name: /select a service/i })).toHaveValue(routedService.uuid);
  });

  it('blocks editing when the existing appointment service is no longer available', async () => {
    const user = userEvent.setup();
    const appointment = makeEditableAppointment();
    mockOpenmrsFetch.mockResolvedValue({ data: [] } as unknown as FetchResponse);

    renderWithSwr(<AppointmentForm {...defaultProps} context="editing" appointment={appointment} />);

    await waitForLoadingToFinish();
    await user.click(screen.getByRole('button', { name: /save and close/i }));

    expect(
      await screen.findAllByText(
        /The selected service is no longer available for this patient or UPSS. Select another service./,
      ),
    ).not.toHaveLength(0);
    expect(mockSaveAppointment).not.toHaveBeenCalled();
  });

  it('locks a Consulta Externa provider to the current session location when creating an appointment', async () => {
    const user = userEvent.setup();
    const externalConsultationLocation = {
      ...mockLocations.data.results[0],
      uuid: 'external-consultation-location-uuid',
      display: 'UPSS - CONSULTA EXTERNA',
      name: 'UPSS - CONSULTA EXTERNA',
    };
    const anotherLocation = mockLocations.data.results[1];
    const service = {
      ...mockUseAppointmentServiceData[0],
      location: externalConsultationLocation,
    };
    mockUseLocations.mockReturnValue([externalConsultationLocation, anotherLocation]);
    mockUseSession.mockReturnValue({
      ...mockSession.data,
      sessionLocation: externalConsultationLocation,
    } as ReturnType<typeof useSession>);
    mockOpenmrsFetch.mockResolvedValue({ data: [service] } as unknown as FetchResponse);

    renderWithSwr(<AppointmentForm {...defaultProps} />);

    await waitForLoadingToFinish();

    const locationSelect = screen.getByRole('combobox', { name: /select a UPSS/i });
    expect(locationSelect).toHaveValue(externalConsultationLocation.uuid);
    expect(locationSelect).toBeDisabled();

    await user.selectOptions(screen.getByRole('combobox', { name: /select a service/i }), [service.uuid]);

    expect(locationSelect).toHaveValue(externalConsultationLocation.uuid);
  });

  it('keeps the appointment location editable for admission users in Consulta Externa', async () => {
    const externalConsultationLocation = {
      ...mockSession.data.sessionLocation,
      display: 'UPSS - CONSULTA EXTERNA',
      name: 'UPSS - CONSULTA EXTERNA',
    };
    mockUseSession.mockReturnValue({
      ...mockSession.data,
      currentProvider: undefined,
      sessionLocation: externalConsultationLocation,
    } as unknown as ReturnType<typeof useSession>);
    mockOpenmrsFetch.mockResolvedValue({ data: mockUseAppointmentServiceData } as unknown as FetchResponse);

    renderWithSwr(<AppointmentForm {...defaultProps} />);

    await waitForLoadingToFinish();

    const locationSelect = screen.getByRole('combobox', { name: /select a UPSS/i });
    expect(locationSelect).toBeEnabled();
    expect(locationSelect).toHaveValue('');
  });

  it('prevents scientific notation, signs, and decimals in appointment duration', async () => {
    mockOpenmrsFetch.mockResolvedValue({ data: mockUseAppointmentServiceData } as unknown as FetchResponse);

    renderWithSwr(<AppointmentForm {...defaultProps} />);

    await waitForLoadingToFinish();

    const durationInput = screen.getByRole('spinbutton', { name: /duration/i });
    for (const key of ['e', 'E', '+', '-', '.', ',']) {
      expect(fireEvent.keyDown(durationInput, { key })).toBe(false);
    }
    expect(
      fireEvent.paste(durationInput, {
        clipboardData: { getData: () => '1e2' },
      }),
    ).toBe(false);
  });

  it.each([720, 721])('validates a service duration of %i minutes before saving', async (durationMins) => {
    const user = userEvent.setup();
    mockOpenmrsFetch.mockResolvedValue({
      data: [{ ...mockUseAppointmentServiceData[0], durationMins }],
    } as unknown as FetchResponse);
    mockSaveAppointment.mockResolvedValue({ status: 201 } as FetchResponse);
    renderWithSwr(<AppointmentForm {...defaultProps} />);
    await waitForLoadingToFinish();
    await selectLocationAndService(user);
    await user.selectOptions(screen.getByRole('combobox', { name: /select the type of appointment/i }), 'Scheduled');
    const duration = screen.getByRole('spinbutton', { name: /duration/i });
    expect(duration).toHaveAttribute('max', '720');
    // Submit directly to verify schema validation even when browser validation is bypassed.
    fireEvent.submit(duration.closest('form'));
    if (durationMins === 720) {
      await waitFor(() => expect(mockSaveAppointment).toHaveBeenCalledOnce());
      const saved = mockSaveAppointment.mock.calls[0][0];
      expect(dayjs(saved.endDateTime).diff(dayjs(saved.startDateTime), 'minutes')).toBe(720);
    } else {
      expect(await screen.findByText('Duration cannot exceed 720 minutes (12 hours)')).toBeInTheDocument();
      expect(mockSaveAppointment).not.toHaveBeenCalled();
    }
  });

  it('keeps the form open when the appointment date is cleared and allows correcting it', async () => {
    const user = userEvent.setup();
    mockUserHasAccess.mockImplementation((privilege) => privilege === appointmentStartDateEditPrivilege);
    mockOpenmrsFetch.mockResolvedValue({ data: mockUseAppointmentServiceData } as unknown as FetchResponse);
    mockSaveAppointment.mockResolvedValue({ status: 201 } as FetchResponse);
    renderWithSwr(<AppointmentForm {...defaultProps} />);
    await waitForLoadingToFinish();
    await fillRequiredAppointmentFields(user);
    const dateInput = screen.getByTestId('datePickerInput');
    fireEvent.change(dateInput, { target: { value: '' } });
    expect(screen.getByRole('region', { name: 'Appointment calendar' })).toBeInTheDocument();
    fireEvent.submit(dateInput.closest('form'));
    expect(await screen.findByText('Enter a valid appointment date')).toBeInTheDocument();
    expect(mockSaveAppointment).not.toHaveBeenCalled();
    fireEvent.change(dateInput, { target: { value: dayjs().add(1, 'day').format('YYYY-MM-DD') } });
    fireEvent.submit(dateInput.closest('form'));
    await waitFor(() => expect(mockSaveAppointment).toHaveBeenCalledOnce());
  });

  it('closes the workspace when the cancel button is clicked', async () => {
    const user = userEvent.setup();

    mockOpenmrsFetch.mockResolvedValueOnce(mockUseAppointmentServiceData as unknown as FetchResponse);

    renderWithSwr(<AppointmentForm {...defaultProps} />);

    await waitForLoadingToFinish();

    const cancelButton = screen.getByRole('button', { name: /Discard/i });
    await user.click(cancelButton);

    expect(defaultProps.closeWorkspace).toHaveBeenCalledTimes(1);
  });

  it('notifies the appointments table when the workspace is closed', async () => {
    const onWorkspaceClose = vi.fn();
    mockOpenmrsFetch.mockResolvedValueOnce(mockUseAppointmentServiceData as unknown as FetchResponse);

    const { unmount } = renderWithSwr(<AppointmentForm {...defaultProps} onWorkspaceClose={onWorkspaceClose} />);

    await waitForLoadingToFinish();
    unmount();

    expect(onWorkspaceClose).toHaveBeenCalledTimes(1);
  });

  it('renders a success snackbar upon successfully scheduling an appointment', async () => {
    const user = userEvent.setup();

    mockOpenmrsFetch.mockResolvedValue({
      data: mockUseAppointmentServiceData,
    } as unknown as FetchResponse);
    mockSaveAppointment.mockResolvedValue({
      status: 201,
      statusText: 'Created',
    } as FetchResponse);

    renderWithSwr(<AppointmentForm {...defaultProps} />);

    await waitForLoadingToFinish();

    const saveButton = screen.getByRole('button', { name: /save and close/i });

    await fillRequiredAppointmentFields(user);
    await user.click(saveButton);

    expect(mockSaveAppointment).toHaveBeenCalledTimes(1);
    expect(mockSaveAppointment).toHaveBeenCalledWith(
      expect.objectContaining({
        appointmentKind: 'Scheduled',
        comments: '',
        dateAppointmentScheduled: expect.stringMatching(dateTimeRegex),
        endDateTime: expect.stringMatching(dateTimeRegex),
        locationUuid: 'b1a8b05e-3542-4037-bbd3-998ee9c40574',
        patientUuid: mockPatient.id,
        providers: [{ uuid: 'f9badd80-ab76-11e2-9e96-0800200c9a66' }],
        serviceUuid: 'e2ec9cf0-ec38-4d2b-af6c-59c82fa30b90',
        startDateTime: expect.stringMatching(dateTimeRegex),
        status: AppointmentStatus.SCHEDULED,
        uuid: undefined,
      }),
      expect.anything(),
    );

    expect(mockShowSnackbar).toHaveBeenCalledTimes(1);
    expect(mockShowSnackbar).toHaveBeenCalledWith({
      kind: 'success',
      isLowContrast: true,
      subtitle: 'It is now visible on the Appointments page',
      title: 'Appointment scheduled',
    });
    await waitFor(() => {
      expect(defaultProps.closeWorkspace).toHaveBeenCalledWith({ discardUnsavedChanges: true });
    });
  });

  it('fresh-checks vital status and blocks creation when the patient died after the form opened', async () => {
    const user = userEvent.setup();
    mockOpenmrsFetch.mockResolvedValue({ data: mockUseAppointmentServiceData } as unknown as FetchResponse);
    mockAssertPatientCanReceiveAppointment.mockRejectedValueOnce(
      Object.assign(new Error('deceased patient'), { code: DECEASED_PATIENT_APPOINTMENT_BLOCKED }),
    );

    renderWithSwr(<AppointmentForm {...defaultProps} />);
    await waitForLoadingToFinish();
    await fillRequiredAppointmentFields(user);
    await user.click(screen.getByRole('button', { name: /save and close/i }));

    await waitFor(() =>
      expect(mockShowSnackbar).toHaveBeenCalledWith(
        expect.objectContaining({
          kind: 'error',
          subtitle: 'Appointments cannot be created for a deceased patient.',
        }),
      ),
    );
    expect(mockAssertPatientCanReceiveAppointment).toHaveBeenCalledWith(mockPatient.id);
    expect(mockSaveAppointment).not.toHaveBeenCalled();
  });

  it('allows saving with an eligible provider in warn mode', async () => {
    const user = userEvent.setup();
    const categoryUuid = 'a0d4e64e-eb63-4271-bdf1-ffa10392c282';
    const categorizedService = {
      ...mockUseAppointmentServiceData[0],
      speciality: { uuid: categoryUuid, display: 'Odontología general' },
    };
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
      appointmentTypes: ['Scheduled', 'WalkIn'],
      providerSchedulingCategoryValidation: {
        mode: 'warn',
        providerAttributeTypeUuid: '3961cbdd-3240-4b70-99ca-5f63af488b15',
      },
    });
    mockOpenmrsFetch.mockResolvedValue({
      data: [categorizedService],
    } as unknown as FetchResponse);
    mockSaveAppointment.mockResolvedValue({ status: 201 } as FetchResponse);

    renderWithSwr(<AppointmentForm {...defaultProps} />);
    await waitForLoadingToFinish();
    await fillRequiredAppointmentFields(user);

    expect(screen.queryByText('Categoría de agenda no confirmada')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /save and close/i }));

    await waitFor(() => expect(mockSaveAppointment).toHaveBeenCalledTimes(1));
  });

  it.each([
    'off',
    'warn',
    'strict',
  ] as const)('applies %s category validation to the provider selector', async (mode) => {
    const user = userEvent.setup();
    const providerAttributeTypeUuid = '3961cbdd-3240-4b70-99ca-5f63af488b15';
    const categoryUuid = 'a0d4e64e-eb63-4271-bdf1-ffa10392c282';
    const categorizedService = {
      ...mockUseAppointmentServiceData[0],
      speciality: {
        uuid: categoryUuid,
        display: 'Odontología general',
      },
    };
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
      appointmentTypes: ['Scheduled', 'WalkIn'],
      providerSchedulingCategoryValidation: {
        mode,
        providerAttributeTypeUuid,
      },
    });
    mockUseProviders.mockReturnValue({
      providers: [
        {
          ...mockProviders.data[0],
          attributes: [
            {
              attributeType: { uuid: providerAttributeTypeUuid },
              uuid: 'matching-category-attribute',
              value: categoryUuid,
              voided: false,
            },
          ],
        },
        {
          ...mockProviders.data[1],
          attributes: [
            {
              attributeType: { uuid: providerAttributeTypeUuid },
              uuid: 'different-category-attribute',
              value: 'different-category-uuid',
              voided: false,
            },
          ],
        },
      ],
      isLoading: false,
      error: null,
      isValidating: false,
    });
    mockOpenmrsFetch.mockResolvedValue({
      data: [categorizedService],
    } as unknown as FetchResponse);

    renderWithSwr(<AppointmentForm {...defaultProps} />);
    await waitForLoadingToFinish();
    await selectLocationAndService(user);
    await enableResponsibleProvider(user);
    expect(screen.getByRole('option', { name: mockProviders.data[0].display })).toBeInTheDocument();
    if (mode === 'strict') {
      expect(screen.queryByRole('option', { name: mockProviders.data[1].display })).not.toBeInTheDocument();
    } else {
      expect(screen.getByRole('option', { name: mockProviders.data[1].display })).toBeInTheDocument();
    }
  });

  it.each(['off', 'warn', 'strict'] as const)(
    'saves a profession-only service with its selected provider in %s mode',
    async (mode) => {
      const user = userEvent.setup();
      mockUseConfig.mockReturnValue({
        ...getDefaultsFromConfigSchema(configSchema),
        appointmentTypes: ['Scheduled', 'WalkIn'],
        providerSchedulingCategoryValidation: {
          mode,
          providerAttributeTypeUuid: providerCategoryAttributeUuid,
        },
      });
      mockOpenmrsFetch.mockResolvedValue({
        data: [{ ...mockUseAppointmentServiceData[0], speciality: {} }],
      } as unknown as FetchResponse);
      mockSaveAppointment.mockResolvedValue({ status: 201 } as FetchResponse);

      renderWithSwr(<AppointmentForm {...defaultProps} />);
      await waitForLoadingToFinish();
      await fillRequiredAppointmentFields(user);
      expect(screen.queryByText('Scheduling category not confirmed')).not.toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: /save and close/i }));

      await waitFor(() => expect(mockSaveAppointment).toHaveBeenCalledOnce());
      expect(mockSaveAppointment.mock.calls[0][0].providers).toEqual([{ uuid: mockProviders.data[0].uuid }]);
    },
  );

  it.each(['off', 'warn', 'strict'] as const)(
    'handles an existing provider without a matching category in %s mode',
    async (mode) => {
      const user = userEvent.setup();
      const appointment = makeEditableAppointment();
      const legacyProvider = {
        ...mockProviders.data[0],
        uuid: appointment.providers[0].uuid,
        attributes: [],
      };
      mockUseProviders.mockReturnValue({
        providers: [legacyProvider],
        isLoading: false,
        error: null,
        isValidating: false,
      });
      mockUseConfig.mockReturnValue({
        ...getDefaultsFromConfigSchema(configSchema),
        appointmentTypes: ['Scheduled', 'WalkIn'],
        providerSchedulingCategoryValidation: {
          mode,
          providerAttributeTypeUuid: providerCategoryAttributeUuid,
        },
      });
      mockOpenmrsFetch.mockResolvedValue({
        data: [{ ...appointment.service, location: appointment.location }],
      } as unknown as FetchResponse);
      mockSaveAppointment.mockResolvedValue({ status: 201 } as FetchResponse);

      renderWithSwr(<AppointmentForm {...defaultProps} context="editing" appointment={appointment} />);
      await waitForLoadingToFinish();
      if (mode === 'warn') {
        expect(screen.getByText('Scheduling category not confirmed')).toBeInTheDocument();
      } else {
        expect(screen.queryByText('Scheduling category not confirmed')).not.toBeInTheDocument();
      }
      await user.click(screen.getByRole('button', { name: /save and close/i }));

      if (mode === 'strict') {
        expect(await screen.findAllByText(/El personal de salud no está habilitado/)).not.toHaveLength(0);
        expect(mockSaveAppointment).not.toHaveBeenCalled();
      } else {
        await waitFor(() => expect(mockSaveAppointment).toHaveBeenCalledOnce());
        expect(mockSaveAppointment.mock.calls[0][0].providers).toEqual([{ uuid: legacyProvider.uuid }]);
      }
    },
  );

  it('schedules an all-day appointment using the full selected day', async () => {
    const user = userEvent.setup();

    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
      allowAllDayAppointments: true,
      appointmentTypes: ['Scheduled', 'WalkIn'],
    });
    mockOpenmrsFetch.mockResolvedValue({
      data: mockUseAppointmentServiceData,
    } as unknown as FetchResponse);
    mockSaveAppointment.mockResolvedValue({
      status: 201,
      statusText: 'Created',
    } as FetchResponse);

    renderWithSwr(<AppointmentForm {...defaultProps} />);

    await waitForLoadingToFinish();
    await fillRequiredAppointmentFields(user, true);
    await user.click(screen.getByRole('button', { name: /save and close/i }));

    await waitFor(() => expect(mockSaveAppointment).toHaveBeenCalledTimes(1));
    const payload = mockSaveAppointment.mock.calls[0][0];
    expect(payload.startDateTime).toMatch(/T00:00:00/);
    expect(payload.endDateTime).toMatch(/T23:59:59/);
  });

  it.each([false, true])('saves the local calendar-selected day in the payload (all day: %s)', async (allDay) => {
    const user = userEvent.setup();
    vi.stubEnv('TZ', 'America/Lima');
    expect(new Date('2031-01-01T00:00:00Z').getTimezoneOffset()).toBe(300);
    const selectedDate = '2031-01-01';
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
      allowAllDayAppointments: true,
      appointmentTypes: ['Scheduled', 'WalkIn'],
    });
    mockOpenmrsFetch.mockResolvedValue({ data: mockUseAppointmentServiceData } as unknown as FetchResponse);
    mockSaveAppointment.mockResolvedValue({ status: 201 } as FetchResponse);
    renderWithSwr(
      <SelectedDateContext.Provider value={{ selectedDate, setSelectedDate: vi.fn() }}>
        <AppointmentForm {...defaultProps} />
      </SelectedDateContext.Provider>,
    );
    await waitForLoadingToFinish();
    if (!allDay) await user.clear(screen.getByRole('textbox', { name: /time/i }));
    await fillRequiredAppointmentFields(user, allDay);
    await user.click(screen.getByRole('button', { name: /save and close/i }));

    await waitFor(() => expect(mockSaveAppointment).toHaveBeenCalledOnce());
    const payload = mockSaveAppointment.mock.calls[0][0];
    expect(dayjs(payload.startDateTime).format('YYYY-MM-DD')).toBe(selectedDate);
    expect(dayjs(payload.endDateTime).format('YYYY-MM-DD')).toBe(selectedDate);
    expect(dayjs(payload.startDateTime).format('HH:mm')).toBe(allDay ? '00:00' : '09:30');
    expect(dayjs(payload.endDateTime).format('HH:mm')).toBe(allDay ? '23:59' : '09:45');
  });

  it('shows an error and does not save if conflict validation fails', async () => {
    const user = userEvent.setup();

    mockOpenmrsFetch.mockResolvedValue({
      data: mockUseAppointmentServiceData,
    } as unknown as FetchResponse);

    renderWithSwr(<AppointmentForm {...defaultProps} />);

    await waitForLoadingToFinish();
    await fillRequiredAppointmentFields(user);

    const conflictError = new Error('Conflict validation unavailable');
    mockOpenmrsFetch.mockRejectedValueOnce(conflictError);
    await user.click(screen.getByRole('button', { name: /save and close/i }));

    await waitFor(() => {
      expect(mockShowSnackbar).toHaveBeenCalledWith({
        isLowContrast: false,
        kind: 'error',
        subtitle: 'No se pudieron verificar los conflictos de la cita. Intente nuevamente.',
        title: 'Error scheduling appointment',
      });
    });
    expect(mockSaveAppointment).not.toHaveBeenCalled();
  });

  it('renders an error snackbar if there was a problem scheduling an appointment', async () => {
    const user = userEvent.setup();

    const error = {
      message: 'Internal Server Error',
      response: {
        status: 500,
        statusText: 'Internal Server Error',
      },
    };

    mockOpenmrsFetch.mockResolvedValue({
      data: mockUseAppointmentServiceData,
    } as unknown as FetchResponse);
    mockSaveAppointment.mockRejectedValue(error);

    renderWithSwr(<AppointmentForm {...defaultProps} />);

    await waitForLoadingToFinish();

    const saveButton = screen.getByRole('button', { name: /save and close/i });

    await fillRequiredAppointmentFields(user);
    await user.click(saveButton);

    expect(mockSaveAppointment).toHaveBeenCalledTimes(1);
    expect(mockSaveAppointment).toHaveBeenCalledWith(
      expect.objectContaining({
        appointmentKind: 'Scheduled',
        comments: '',
        dateAppointmentScheduled: expect.stringMatching(dateTimeRegex),
        endDateTime: expect.stringMatching(dateTimeRegex),
        locationUuid: 'b1a8b05e-3542-4037-bbd3-998ee9c40574',
        patientUuid: mockPatient.id,
        providers: [{ uuid: 'f9badd80-ab76-11e2-9e96-0800200c9a66' }],
        serviceUuid: 'e2ec9cf0-ec38-4d2b-af6c-59c82fa30b90',
        startDateTime: expect.stringMatching(dateTimeRegex),
        status: AppointmentStatus.SCHEDULED,
        uuid: undefined,
      }),
      expect.anything(),
    );

    expect(mockShowSnackbar).toHaveBeenCalledTimes(1);
    expect(mockShowSnackbar).toHaveBeenCalledWith({
      isLowContrast: false,
      kind: 'error',
      subtitle: 'No se pudo guardar la cita. Revise los datos e intente nuevamente.',
      title: 'Error scheduling appointment',
    });
  });

  it('uses the selected service initial status when creating an appointment', async () => {
    const user = userEvent.setup();
    const requestedService = {
      ...mockUseAppointmentServiceData[0],
      initialAppointmentStatus: AppointmentStatus.REQUESTED,
    };

    mockOpenmrsFetch.mockResolvedValue({ data: [requestedService] } as unknown as FetchResponse);
    mockSaveAppointment.mockResolvedValue({ status: 201 } as FetchResponse);

    renderWithSwr(<AppointmentForm {...defaultProps} />);

    await waitForLoadingToFinish();
    await fillRequiredAppointmentFields(user);
    await user.click(screen.getByRole('button', { name: /save and close/i }));

    await waitFor(() => expect(mockSaveAppointment).toHaveBeenCalledTimes(1));
    expect(mockSaveAppointment.mock.calls[0][0]).toEqual(
      expect.objectContaining({ status: AppointmentStatus.REQUESTED }),
    );
  });

  it('preserves WaitList when the selected service configures it as the initial status', async () => {
    const user = userEvent.setup();
    const waitListService = {
      ...mockUseAppointmentServiceData[0],
      initialAppointmentStatus: AppointmentStatus.WAITLIST,
    };

    mockOpenmrsFetch.mockResolvedValue({ data: [waitListService] } as unknown as FetchResponse);
    mockSaveAppointment.mockResolvedValue({ status: 201 } as FetchResponse);

    renderWithSwr(<AppointmentForm {...defaultProps} />);

    await waitForLoadingToFinish();
    await fillRequiredAppointmentFields(user);
    await user.click(screen.getByRole('button', { name: /save and close/i }));

    await waitFor(() => expect(mockSaveAppointment).toHaveBeenCalledTimes(1));
    expect(mockSaveAppointment.mock.calls[0][0]).toEqual(
      expect.objectContaining({ status: AppointmentStatus.WAITLIST }),
    );
  });

  it('does not allow a workflow status as the initial status of a new appointment', async () => {
    const user = userEvent.setup();
    const serviceWithInvalidInitialStatus = {
      ...mockUseAppointmentServiceData[0],
      initialAppointmentStatus: AppointmentStatus.COMPLETED,
    };

    mockOpenmrsFetch.mockResolvedValue({ data: [serviceWithInvalidInitialStatus] } as unknown as FetchResponse);
    mockSaveAppointment.mockResolvedValue({ status: 201 } as FetchResponse);

    renderWithSwr(<AppointmentForm {...defaultProps} />);

    await waitForLoadingToFinish();
    await fillRequiredAppointmentFields(user);
    await user.click(screen.getByRole('button', { name: /save and close/i }));

    await waitFor(() => expect(mockSaveAppointment).toHaveBeenCalledTimes(1));
    expect(mockSaveAppointment.mock.calls[0][0]).toEqual(
      expect.objectContaining({ status: AppointmentStatus.SCHEDULED }),
    );
  });

  it('shows the current appointment status when editing without adding it to the details payload', async () => {
    const user = userEvent.setup();
    const appointment = makeEditableAppointment();

    mockOpenmrsFetch.mockResolvedValue({ data: mockUseAppointmentServiceData } as unknown as FetchResponse);
    mockSaveAppointment.mockResolvedValue({ status: 200 } as FetchResponse);

    renderWithSwr(<AppointmentForm {...defaultProps} context="editing" appointment={appointment} />);

    await waitForLoadingToFinish();
    expect(screen.getByLabelText(/is this a recurring appointment/i)).toBeInTheDocument();
    const statusSelect = screen.getByLabelText(/select status/i) as HTMLSelectElement;
    const statusOptions = Array.from(statusSelect.options, ({ value }) => value);
    expect(statusSelect).toHaveValue(AppointmentStatus.SCHEDULED);
    expect(statusOptions).toEqual([AppointmentStatus.SCHEDULED, AppointmentStatus.CANCELLED, AppointmentStatus.MISSED]);

    await user.click(screen.getByRole('button', { name: /save and close/i }));

    await waitFor(() => expect(mockSaveAppointment).toHaveBeenCalledTimes(1));
    expect(mockGetAppointmentStatus).toHaveBeenCalledWith(appointment.uuid);
    expect(mockOpenmrsFetch).toHaveBeenCalledWith(
      expect.stringContaining('/appointments/conflicts'),
      expect.objectContaining({ body: expect.objectContaining({ uuid: appointment.uuid }) }),
    );
    expect(mockSaveAppointment.mock.calls[0][0]).not.toHaveProperty('status');
    expect(mockSaveAppointment.mock.calls[0][0]).toEqual(expect.objectContaining({ uuid: appointment.uuid }));
    expect(mockChangeAppointmentStatus).not.toHaveBeenCalled();
  });

  it('updates a valid administrative status after saving edited appointment details', async () => {
    const user = userEvent.setup();
    const appointment = makeEditableAppointment();

    mockOpenmrsFetch.mockResolvedValue({ data: mockUseAppointmentServiceData } as unknown as FetchResponse);
    mockSaveAppointment.mockResolvedValue({ status: 200 } as FetchResponse);

    renderWithSwr(<AppointmentForm {...defaultProps} context="editing" appointment={appointment} />);

    await waitForLoadingToFinish();
    await user.selectOptions(screen.getByLabelText(/select status/i), AppointmentStatus.CANCELLED);
    await user.click(screen.getByRole('button', { name: /save and close/i }));

    await waitFor(() =>
      expect(mockChangeAppointmentStatus).toHaveBeenCalledWith(AppointmentStatus.CANCELLED, appointment.uuid),
    );
    expect(mockSaveAppointment.mock.invocationCallOrder[0]).toBeLessThan(
      mockChangeAppointmentStatus.mock.invocationCallOrder[0],
    );
  });

  it('blocks editing when another appointment causes a patient double-booking conflict', async () => {
    const user = userEvent.setup();
    const appointment = makeEditableAppointment();
    mockOpenmrsFetch
      .mockResolvedValueOnce({ data: mockUseAppointmentServiceData } as unknown as FetchResponse)
      .mockResolvedValueOnce({
        status: 200,
        data: { PATIENT_DOUBLE_BOOKING: true },
      } as unknown as FetchResponse);

    renderWithSwr(<AppointmentForm {...defaultProps} context="editing" appointment={appointment} />);

    await waitForLoadingToFinish();
    await user.click(screen.getByRole('button', { name: /save and close/i }));

    await waitFor(() =>
      expect(mockShowSnackbar).toHaveBeenCalledWith(
        expect.objectContaining({
          kind: 'error',
          title: 'Patient already booked for an appointment at this time',
        }),
      ),
    );
    expect(mockSaveAppointment).not.toHaveBeenCalled();
  });

  it('blocks editing when the fresh appointment status is no longer editable', async () => {
    const user = userEvent.setup();
    const appointment = makeEditableAppointment();
    mockOpenmrsFetch.mockResolvedValue({ data: mockUseAppointmentServiceData } as unknown as FetchResponse);
    mockGetAppointmentStatus.mockResolvedValue(AppointmentStatus.CHECKEDIN);

    renderWithSwr(<AppointmentForm {...defaultProps} context="editing" appointment={appointment} />);

    await waitForLoadingToFinish();
    await user.click(screen.getByRole('button', { name: /save and close/i }));

    await waitFor(() =>
      expect(mockShowSnackbar).toHaveBeenCalledWith({
        isLowContrast: false,
        kind: 'error',
        subtitle: 'El estado de la cita cambió y ya no permite editarla. Actualice la lista.',
        title: 'Error editing appointment',
      }),
    );
    expect(mockGetAppointmentStatus).toHaveBeenCalledWith(appointment.uuid);
    expect(mockOpenmrsFetch).not.toHaveBeenCalledWith(
      expect.stringContaining('/appointments/conflicts'),
      expect.anything(),
    );
    expect(mockSaveAppointment).not.toHaveBeenCalled();
  });

  it('blocks an edit when check-in happens after conflict validation but before persistence', async () => {
    const user = userEvent.setup();
    const appointment = makeEditableAppointment();
    mockOpenmrsFetch
      .mockResolvedValueOnce({ data: mockUseAppointmentServiceData } as unknown as FetchResponse)
      .mockResolvedValueOnce({ status: 200, data: null } as unknown as FetchResponse);
    mockGetAppointmentStatus
      .mockResolvedValueOnce(AppointmentStatus.SCHEDULED)
      .mockResolvedValueOnce(AppointmentStatus.CHECKEDIN);

    renderWithSwr(<AppointmentForm {...defaultProps} context="editing" appointment={appointment} />);

    await waitForLoadingToFinish();
    await user.click(screen.getByRole('button', { name: /save and close/i }));

    await waitFor(() => expect(mockGetAppointmentStatus).toHaveBeenCalledTimes(2));
    expect(mockShowSnackbar).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'error',
        subtitle: 'El estado de la cita cambió y ya no permite editarla. Actualice la lista.',
      }),
    );
    expect(mockSaveAppointment).not.toHaveBeenCalled();
  });

  it('fails closed without exposing technical details when the fresh status check fails', async () => {
    const user = userEvent.setup();
    const appointment = makeEditableAppointment();
    mockOpenmrsFetch.mockResolvedValue({ data: mockUseAppointmentServiceData } as unknown as FetchResponse);
    mockGetAppointmentStatus.mockRejectedValue(new Error('SQL connection refused at db.internal'));

    renderWithSwr(<AppointmentForm {...defaultProps} context="editing" appointment={appointment} />);

    await waitForLoadingToFinish();
    await user.click(screen.getByRole('button', { name: /save and close/i }));

    await waitFor(() =>
      expect(mockShowSnackbar).toHaveBeenCalledWith({
        isLowContrast: false,
        kind: 'error',
        subtitle: 'No se pudo verificar el estado actual de la cita. Intente nuevamente.',
        title: 'Error editing appointment',
      }),
    );
    expect(mockSaveAppointment).not.toHaveBeenCalled();
  });

  it('keeps the appointment issue date read-only', async () => {
    mockOpenmrsFetch.mockResolvedValue({ data: mockUseAppointmentServiceData } as unknown as FetchResponse);

    renderWithSwr(<AppointmentForm {...defaultProps} />);

    await waitForLoadingToFinish();

    expect(screen.getByTestId('dateAppointmentScheduledPickerInput')).toHaveAttribute('readonly');
  });

  it('allows editing the appointment issue date with the issue-date privilege', async () => {
    // Backdating is what the privilege is for: an appointment issued on paper
    // yesterday and registered today should record the day it was issued.
    mockUserHasAccess.mockImplementation((privilege) => privilege === appointmentIssueDateEditPrivilege);
    mockOpenmrsFetch.mockResolvedValue({ data: mockUseAppointmentServiceData } as unknown as FetchResponse);

    renderWithSwr(<AppointmentForm {...defaultProps} />);

    await waitForLoadingToFinish();

    expect(mockUserHasAccess).toHaveBeenCalledWith(appointmentIssueDateEditPrivilege, mockSession.data.user);
    expect(screen.getByTestId('dateAppointmentScheduledPickerInput')).not.toHaveAttribute('readonly');
  });

  it('sends the edited issue date rather than the one it started with', async () => {
    // The payload used to read the value computed at mount, which was
    // indistinguishable from the form value while the field was locked. With
    // the privilege opening it, that would persist the old date and drop the
    // edit without telling anyone.
    const user = userEvent.setup();
    mockUserHasAccess.mockImplementation((privilege) => privilege === appointmentIssueDateEditPrivilege);
    mockOpenmrsFetch.mockResolvedValue({ data: mockUseAppointmentServiceData } as unknown as FetchResponse);
    mockSaveAppointment.mockResolvedValue({ status: 201 } as FetchResponse);

    renderWithSwr(<AppointmentForm {...defaultProps} />);

    await waitForLoadingToFinish();

    // The picker parses MM/DD/YYYY in the test locale.
    const yesterday = dayjs().subtract(1, 'day');
    fireEvent.change(screen.getByTestId('dateAppointmentScheduledPickerInput'), {
      target: { value: yesterday.format('MM/DD/YYYY') },
    });
    await fillRequiredAppointmentFields(user);
    await user.click(screen.getByRole('button', { name: /save and close/i }));

    await waitFor(() => expect(mockSaveAppointment).toHaveBeenCalledTimes(1));
    const [payload] = mockSaveAppointment.mock.calls[0];
    expect(dayjs(payload.dateAppointmentScheduled).format('YYYY-MM-DD')).toBe(yesterday.format('YYYY-MM-DD'));
  });

  it('does not let the start-date privilege unlock the issue date', async () => {
    // The two dates are gated separately: moving an appointment is not the same
    // as rewriting when it was issued.
    mockUserHasAccess.mockImplementation((privilege) => privilege === appointmentStartDateEditPrivilege);
    mockOpenmrsFetch.mockResolvedValue({ data: mockUseAppointmentServiceData } as unknown as FetchResponse);

    renderWithSwr(<AppointmentForm {...defaultProps} />);

    await waitForLoadingToFinish();

    expect(screen.getByTestId('dateAppointmentScheduledPickerInput')).toHaveAttribute('readonly');
    expect(screen.getByTestId('datePickerInput')).not.toHaveAttribute('readonly');
  });

  it('keeps the appointment start date read-only without the start-date privilege', async () => {
    mockOpenmrsFetch.mockResolvedValue(mockUseAppointmentServiceData as unknown as FetchResponse);

    renderWithSwr(<AppointmentForm {...defaultProps} />);

    await waitForLoadingToFinish();

    expect(mockUserHasAccess).toHaveBeenCalledWith(appointmentStartDateEditPrivilege, mockSession.data.user);
    expect(screen.getByTestId('datePickerInput')).toHaveAttribute('readonly');
  });

  it('allows editing the appointment start date with the start-date privilege', async () => {
    mockUserHasAccess.mockImplementation((privilege) => privilege === appointmentStartDateEditPrivilege);
    mockOpenmrsFetch.mockResolvedValue(mockUseAppointmentServiceData as unknown as FetchResponse);

    renderWithSwr(<AppointmentForm {...defaultProps} />);

    await waitForLoadingToFinish();

    expect(screen.getByTestId('datePickerInput')).not.toHaveAttribute('readonly');
  });

  it('locks scheduling date and time for a walk-in appointment', async () => {
    const user = userEvent.setup();
    mockUserHasAccess.mockImplementation((privilege) => privilege === appointmentStartDateEditPrivilege);
    mockOpenmrsFetch.mockResolvedValue({ data: mockUseAppointmentServiceData } as unknown as FetchResponse);

    renderWithSwr(<AppointmentForm {...defaultProps} />);
    await waitForLoadingToFinish();
    await selectLocationAndService(user);

    expect(screen.getByLabelText(/appointment calendar/i)).toBeInTheDocument();
    await user.selectOptions(screen.getByRole('combobox', { name: /select the type of appointment/i }), 'WalkIn');

    expect(screen.getByTestId('datePickerInput')).toHaveAttribute('readonly');
    expect(screen.getByRole('textbox', { name: /time/i })).toBeDisabled();
    expect(screen.getByRole('combobox', { name: /time/i })).toBeDisabled();
    expect(screen.getByRole('spinbutton', { name: /duration/i })).toBeEnabled();
    expect(screen.queryByLabelText(/appointment calendar/i)).not.toBeInTheDocument();
  });

  it('rejects a historical appointment date even when the user can edit the field', async () => {
    const user = userEvent.setup();
    mockUserHasAccess.mockImplementation((privilege) => privilege === appointmentStartDateEditPrivilege);
    mockOpenmrsFetch.mockResolvedValue({ data: mockUseAppointmentServiceData } as unknown as FetchResponse);

    renderWithSwr(<AppointmentForm {...defaultProps} />);

    await waitForLoadingToFinish();
    fireEvent.change(screen.getByTestId('datePickerInput'), { target: { value: '01/01/1742' } });
    await fillRequiredAppointmentFields(user);
    await user.click(screen.getByRole('button', { name: /save and close/i }));

    expect(await screen.findByText('The appointment date cannot be in the past')).toBeInTheDocument();
    expect(mockSaveAppointment).not.toHaveBeenCalled();
  });

  it('rejects a future appointment issue date if the read-only form value is tampered with', async () => {
    const user = userEvent.setup();
    mockUserHasAccess.mockReturnValue(true);
    mockOpenmrsFetch.mockResolvedValue({ data: mockUseAppointmentServiceData } as unknown as FetchResponse);

    renderWithSwr(<AppointmentForm {...defaultProps} />);

    await waitForLoadingToFinish();
    fireEvent.change(screen.getByTestId('dateAppointmentScheduledPickerInput'), {
      target: { value: '01/01/2100' },
    });
    await fillRequiredAppointmentFields(user);
    await user.click(screen.getByRole('button', { name: /save and close/i }));

    expect(await screen.findByText('The appointment issue date cannot be in the future')).toBeInTheDocument();
    expect(mockSaveAppointment).not.toHaveBeenCalled();
  });

  it('keeps responsible provider assignment disabled by default and toggles it without losing the form', async () => {
    const user = userEvent.setup();
    mockUseSession.mockReturnValue({
      ...mockSession.data,
      currentProvider: { ...mockSession.data.currentProvider, uuid: mockProviders.data[0].uuid },
    } as ReturnType<typeof useSession>);
    mockOpenmrsFetch.mockResolvedValue({ data: mockUseAppointmentServiceData } as unknown as FetchResponse);

    renderWithSwr(<AppointmentForm {...defaultProps} />);

    await waitForLoadingToFinish();
    await selectLocationAndService(user);

    const providerSwitch = screen.getByRole('switch', { name: /responsible provider/i });
    expect(providerSwitch).toHaveAttribute('type', 'button');
    expect(providerSwitch).toHaveAttribute('aria-checked', 'false');
    expect(screen.queryByRole('combobox', { name: /select a provider/i })).not.toBeInTheDocument();

    await user.click(providerSwitch);

    expect(providerSwitch).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('combobox', { name: /select a provider/i })).toHaveValue('');
    expect(screen.getByRole('button', { name: /save and close/i })).toBeInTheDocument();
  });

  it('warns a provider when they select another responsible provider', async () => {
    const user = userEvent.setup();
    mockUseSession.mockReturnValue({
      ...mockSession.data,
      currentProvider: { ...mockSession.data.currentProvider, uuid: mockProviders.data[0].uuid },
    } as ReturnType<typeof useSession>);
    mockOpenmrsFetch.mockResolvedValue({ data: mockUseAppointmentServiceData } as unknown as FetchResponse);

    renderWithSwr(<AppointmentForm {...defaultProps} />);

    await waitForLoadingToFinish();
    await selectLocationAndService(user);

    expect(screen.queryByText('Otro personal de salud seleccionado')).not.toBeInTheDocument();
    await enableResponsibleProvider(user);
    await user.selectOptions(screen.getByRole('combobox', { name: /select a provider/i }), mockProviders.data[1].uuid);

    expect(screen.getByText('Otro personal de salud seleccionado')).toBeInTheDocument();
    expect(
      screen.getByText(
        `Ha seleccionado a ${mockProviders.data[1].display} en lugar de usted. Verifique el responsable antes de guardar la cita.`,
      ),
    ).toBeInTheDocument();
  });

  it('leaves the responsible provider unselected when the user has no provider account', async () => {
    const user = userEvent.setup();
    mockUseSession.mockReturnValue({
      ...mockSession.data,
      currentProvider: undefined,
    } as unknown as ReturnType<typeof useSession>);
    mockOpenmrsFetch.mockResolvedValue({ data: mockUseAppointmentServiceData } as unknown as FetchResponse);

    renderWithSwr(<AppointmentForm {...defaultProps} />);

    await waitForLoadingToFinish();
    await selectLocationAndService(user);

    expect(screen.getByRole('switch', { name: /responsible provider/i })).toHaveAttribute('aria-checked', 'false');
    expect(screen.queryByRole('combobox', { name: /select a provider/i })).not.toBeInTheDocument();
  });

  it('filters appointment services using configured patient gender rules', async () => {
    const user = userEvent.setup();
    const restrictedService = {
      ...mockUseAppointmentServiceData[0],
      name: 'Atención ambulatoria por obstetra',
      uuid: 'female-only-service',
    };
    const unrestrictedService = {
      ...mockUseAppointmentServiceData[0],
      name: 'Consulta ambulatoria por médico general',
      uuid: 'unrestricted-service',
    };
    mockUsePatient.mockReturnValue({
      error: null,
      isLoading: false,
      patient: { id: mockPatient.uuid, gender: 'male' } as fhir4.Patient,
      patientUuid: mockPatient.uuid,
    });
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
      appointmentTypes: ['Scheduled', 'WalkIn'],
      appointmentServiceGenderRules: [
        {
          appointmentServiceUuid: restrictedService.uuid,
          allowedGenders: ['F'],
        },
      ],
    });
    mockOpenmrsFetch.mockResolvedValue({
      data: [restrictedService, unrestrictedService],
    } as unknown as FetchResponse);

    renderWithSwr(<AppointmentForm {...defaultProps} />);

    await waitForLoadingToFinish();
    await user.selectOptions(screen.getByRole('combobox', { name: /select a UPSS/i }), [
      mockLocations.data.results[1].uuid,
    ]);

    expect(screen.queryByRole('option', { name: restrictedService.name })).not.toBeInTheDocument();
    expect(screen.getByRole('option', { name: unrestrictedService.name })).toBeInTheDocument();
  });

  it('lists the available responsible providers', async () => {
    const user = userEvent.setup();
    mockUseSession.mockReturnValue({
      ...mockSession.data,
      currentProvider: undefined,
    } as unknown as ReturnType<typeof useSession>);
    mockOpenmrsFetch.mockResolvedValue({ data: mockUseAppointmentServiceData } as unknown as FetchResponse);

    renderWithSwr(<AppointmentForm {...defaultProps} />);

    await waitForLoadingToFinish();
    await selectLocationAndService(user);
    await enableResponsibleProvider(user);

    expect(screen.getByRole('option', { name: 'doctor - Amstrong Neil' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'doctor - James Cook' })).toBeInTheDocument();
  });

  it('preserves the original issue date when a read-only form value is tampered with', async () => {
    const user = userEvent.setup();
    const appointment = makeEditableAppointment();
    appointment.dateAppointmentScheduled = '2026-07-01T09:00:00-05:00';
    mockOpenmrsFetch.mockResolvedValue({ data: mockUseAppointmentServiceData } as unknown as FetchResponse);
    mockSaveAppointment.mockResolvedValue({ status: 200 } as FetchResponse);

    renderWithSwr(<AppointmentForm {...defaultProps} context="editing" appointment={appointment} />);

    await waitForLoadingToFinish();
    fireEvent.change(screen.getByTestId('dateAppointmentScheduledPickerInput'), {
      target: { value: '01/06/2026' },
    });
    await user.click(screen.getByRole('button', { name: /save and close/i }));

    await waitFor(() => expect(mockSaveAppointment).toHaveBeenCalledTimes(1));
    expect(new Date(mockSaveAppointment.mock.calls[0][0].dateAppointmentScheduled).toISOString()).toBe(
      new Date(appointment.dateAppointmentScheduled).toISOString(),
    );
  });

  it('preserves the local date and instant when editing a stored appointment across the UTC year boundary', async () => {
    vi.stubEnv('TZ', 'America/Lima');
    const user = userEvent.setup();
    const appointment = {
      ...makeEditableAppointment(),
      startDateTime: '2031-01-01T04:30:00.000Z',
      endDateTime: '2031-01-01T04:50:00.000Z',
    };
    mockOpenmrsFetch.mockResolvedValue({ data: mockUseAppointmentServiceData } as unknown as FetchResponse);
    mockSaveAppointment.mockResolvedValue({ status: 200 } as FetchResponse);
    renderWithSwr(<AppointmentForm {...defaultProps} context="editing" appointment={appointment} />);
    await waitForLoadingToFinish();
    await user.click(screen.getByRole('button', { name: /save and close/i }));
    await waitFor(() => expect(mockSaveAppointment).toHaveBeenCalledOnce());
    const payload = mockSaveAppointment.mock.calls[0][0];
    expect(dayjs(payload.startDateTime).format('YYYY-MM-DD')).toBe('2030-12-31');
    expect(new Date(payload.startDateTime).toISOString()).toBe(appointment.startDateTime);
    expect(new Date(payload.endDateTime).toISOString()).toBe(appointment.endDateTime);
  });
});
