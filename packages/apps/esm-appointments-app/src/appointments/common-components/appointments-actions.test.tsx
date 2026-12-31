import {
  getDefaultsFromConfigSchema,
  navigate,
  showModal,
  useConfig,
  userHasAccess,
  useSession,
} from '@openmrs/esm-framework';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ConfigObject, configSchema } from '../../config-schema';
import { useTodaysVisits } from '../../hooks/useTodaysVisits';
import { type Appointment, AppointmentKind, AppointmentStatus } from '../../types';
import AppointmentActions from './appointments-actions.component';

const mockNavigate = vi.mocked(navigate);
const mockShowModal = vi.mocked(showModal);
const mockUseSession = vi.mocked(useSession);
const mockUserHasAccess = vi.mocked(userHasAccess);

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
    person: { uuid: '24252571-dd5a-11e6-9d9c-0242ac150002', display: 'Dr James Cook' },
  },
  location: { name: 'HIV Clinic', uuid: '2131aff8-2e2a-480a-b7ab-4ac53250262b' },
  startDateTime: new Date().toISOString(),
  appointmentKind: AppointmentKind.WALKIN,
  status: null,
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

const defaultProps = {
  visits: [],
  appointment: appointment,
  scheduleType: 'Pending',
  mutate: () => {},
};

const mockUseConfig = vi.mocked(useConfig<ConfigObject>);
const mockUseTodaysVisits = vi.mocked(useTodaysVisits);

vi.mock('../../hooks/useTodaysVisits', async () => ({
  ...(await vi.importActual('../../hooks/useTodaysVisits')),
  useTodaysVisits: vi.fn(),
}));

const activeVisit = (appointmentUuid = appointment.uuid) => ({
  uuid: 'linked-active-visit-uuid',
  patient: { uuid: appointment.patient.uuid },
  startDatetime: new Date().toISOString(),
  stopDatetime: null,
  attributes: [
    {
      attributeType: { uuid: '193508ab-20c6-5291-9f23-0257335eaabd' },
      value: appointmentUuid,
    },
  ],
});

describe('AppointmentActions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseSession.mockReturnValue({ user: { uuid: 'user-1' } } as ReturnType<typeof useSession>);
    mockUserHasAccess.mockReturnValue(true);
  });

  afterAll(() => {
    vi.useRealTimers();
  });

  it('renders the check in button when appointment is today and enabled', () => {
    appointment.status = AppointmentStatus.SCHEDULED;

    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
      checkInButton: { enabled: true, showIfActiveVisit: false, customUrl: '' },
      checkOutButton: { enabled: true, customUrl: '' },
    });

    mockUseTodaysVisits.mockReturnValue({
      visits: [],
      error: null,
      isLoading: false,
      mutateVisit: vi.fn(),
    });

    render(<AppointmentActions {...defaultProps} />);
    expect(screen.getByText(/check in/i)).toBeInTheDocument();
  });

  it('offers a safe retry if check-in requires ruling out an active visit and the lookup failed', async () => {
    const user = userEvent.setup();
    appointment.status = AppointmentStatus.SCHEDULED;
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
      checkInButton: { enabled: true, showIfActiveVisit: false, customUrl: '' },
    });
    const mutateVisit = vi.fn();
    mockUseTodaysVisits.mockReturnValue({
      visits: [],
      error: new Error('private server response'),
      isLoading: false,
      mutateVisit,
    });

    const { rerender } = render(<AppointmentActions {...defaultProps} checkInOnly />);
    expect(screen.queryByText(/check in/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/private server response/i)).not.toBeInTheDocument();
    const retry = screen.getByRole('button', { name: 'Retry visit check' });
    expect(retry).toHaveTextContent('Retry');
    expect(retry).toHaveAttribute('title', 'Retry visit check');
    await user.click(retry);
    expect(mutateVisit).toHaveBeenCalledTimes(1);
    expect(mockShowModal).not.toHaveBeenCalled();
    mockUseTodaysVisits.mockReturnValue({ visits: [], error: null, isLoading: false, mutateVisit });
    rerender(<AppointmentActions {...defaultProps} checkInOnly />);
    expect(screen.getByText(/check in/i)).toBeInTheDocument();
  });

  it.each([true, false])(
    'respects check-in permissions on a failed lookup when showIfActiveVisit is %s',
    (showIfActiveVisit) => {
      appointment.status = AppointmentStatus.SCHEDULED;
      mockUseConfig.mockReturnValue({
        ...getDefaultsFromConfigSchema(configSchema),
        checkInButton: { enabled: true, showIfActiveVisit, customUrl: '' },
      });
      mockUseTodaysVisits.mockReturnValue({
        visits: [activeVisit()],
        error: new Error('Offline'),
        isLoading: false,
        mutateVisit: vi.fn(),
      });
      const { rerender } = render(<AppointmentActions {...defaultProps} />);
      expect(
        screen.getByRole('button', { name: showIfActiveVisit ? /check in/i : /retry visit check/i }),
      ).toBeVisible();
      mockUserHasAccess.mockReturnValue(false);
      rerender(<AppointmentActions {...defaultProps} />);
      expect(screen.queryByRole('button')).not.toBeInTheDocument();
    },
  );

  it('offers check-in with exactly the home base and edit privileges', () => {
    appointment.status = AppointmentStatus.SCHEDULED;
    const grantedPrivileges = new Set(['app:home.citas', 'app:home.citas.editar']);
    mockUserHasAccess.mockImplementation((requiredPrivileges) => {
      const privileges = Array.isArray(requiredPrivileges) ? requiredPrivileges : [requiredPrivileges];
      return privileges.every((privilege) => grantedPrivileges.has(privilege));
    });
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
      checkInButton: { enabled: true, showIfActiveVisit: false, customUrl: '' },
      checkOutButton: { enabled: true, customUrl: '' },
    });
    mockUseTodaysVisits.mockReturnValue({
      visits: [],
      error: null,
      isLoading: false,
      mutateVisit: vi.fn(),
    });

    render(<AppointmentActions {...defaultProps} />);

    expect(screen.getByRole('button', { name: /check in/i })).toBeInTheDocument();
    expect(mockUserHasAccess).toHaveBeenCalledWith(['app:home.citas', 'app:home.citas.editar'], expect.anything());
  });

  it('keeps chart usage limited to check-in without exposing checkout actions', () => {
    appointment.status = AppointmentStatus.SCHEDULED;
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
      checkInButton: { enabled: true, showIfActiveVisit: false, customUrl: '' },
      checkOutButton: { enabled: true, customUrl: '' },
    });
    mockUseTodaysVisits.mockReturnValue({
      visits: [],
      error: null,
      isLoading: false,
      mutateVisit: vi.fn(),
    });

    render(<AppointmentActions {...defaultProps} checkInOnly />);

    expect(screen.getByRole('button', { name: /check in/i })).toBeInTheDocument();
    expect(mockUserHasAccess).toHaveBeenCalledWith(['app:home.citas', 'app:home.citas.editar'], expect.anything());
    expect(mockUserHasAccess).not.toHaveBeenCalledWith(
      ['app:home.citas', 'app:home.citas.editar.finalizarAtencion'],
      expect.anything(),
    );
  });

  it.each(['app:home.citas', 'app:home.citas.editar'])('does not offer check-in without %s', (missingPrivilege) => {
    appointment.status = AppointmentStatus.SCHEDULED;
    mockUserHasAccess.mockImplementation((requiredPrivileges) => {
      const privileges = Array.isArray(requiredPrivileges) ? requiredPrivileges : [requiredPrivileges];
      return !privileges.includes(missingPrivilege);
    });
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
      checkInButton: { enabled: true, showIfActiveVisit: false, customUrl: '' },
      checkOutButton: { enabled: true, customUrl: '' },
    });
    mockUseTodaysVisits.mockReturnValue({
      visits: [],
      error: null,
      isLoading: false,
      mutateVisit: vi.fn(),
    });

    render(<AppointmentActions {...defaultProps} />);

    expect(screen.queryByRole('button', { name: /check in/i })).not.toBeInTheDocument();
  });

  it('authorizes finalization with the base and finalize privileges without requiring general edit or Add Visits', () => {
    appointment.status = AppointmentStatus.CHECKEDIN;
    mockUserHasAccess.mockImplementation((requiredPrivileges) =>
      Array.isArray(requiredPrivileges)
        ? !requiredPrivileges.includes('Add Visits') && !requiredPrivileges.includes('app:home.citas.editar')
        : true,
    );
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
      checkInButton: { enabled: true, showIfActiveVisit: false, customUrl: '' },
      checkOutButton: { enabled: true, customUrl: '' },
    });
    mockUseTodaysVisits.mockReturnValue({
      visits: [],
      error: null,
      isLoading: false,
      mutateVisit: vi.fn(),
    });

    render(<AppointmentActions {...defaultProps} />);

    expect(screen.getByRole('button', { name: /regularizar admisión/i })).toHaveAttribute(
      'title',
      'La cita tiene la llegada registrada pero no tiene una consulta activa vinculada. Revise y regularice su estado.',
    );
    expect(mockUserHasAccess).toHaveBeenCalledWith(
      ['app:home.citas', 'app:home.citas.editar.finalizarAtencion'],
      expect.anything(),
    );
  });

  it('does not render check in button when disabled', () => {
    appointment.status = AppointmentStatus.SCHEDULED;

    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
      checkInButton: { enabled: false, showIfActiveVisit: false, customUrl: '' },
      checkOutButton: { enabled: true, customUrl: '' },
    });

    mockUseTodaysVisits.mockReturnValue({
      visits: [],
      error: null,
      isLoading: false,
      mutateVisit: vi.fn(),
    });

    render(<AppointmentActions {...defaultProps} />);
    expect(screen.queryByText(/check in/i)).not.toBeInTheDocument();
  });

  it('opens the arrival modal when clicking check in', async () => {
    appointment.status = AppointmentStatus.SCHEDULED;
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
      checkInButton: { enabled: true, showIfActiveVisit: false, customUrl: '' },
      checkOutButton: { enabled: true, customUrl: '' },
    });
    mockUseTodaysVisits.mockReturnValue({
      visits: [],
      error: null,
      isLoading: false,
      mutateVisit: vi.fn(),
    });

    render(<AppointmentActions {...defaultProps} />);
    await userEvent.click(screen.getByRole('button', { name: /check in/i }));

    expect(mockShowModal).toHaveBeenCalledWith(
      'appointment-arrival-modal',
      expect.objectContaining({
        appointment,
        patientUuid: appointment.patient.uuid,
        mutateVisits: expect.any(Function),
        closeModal: expect.any(Function),
      }),
    );
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('navigates to the custom check-in URL instead of opening the arrival modal', async () => {
    appointment.status = AppointmentStatus.SCHEDULED;
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
      checkInButton: { enabled: true, showIfActiveVisit: false, customUrl: '/custom/check-in' },
      checkOutButton: { enabled: true, customUrl: '' },
    });
    mockUseTodaysVisits.mockReturnValue({
      visits: [],
      error: null,
      isLoading: false,
      mutateVisit: vi.fn(),
    });

    render(<AppointmentActions {...defaultProps} />);
    await userEvent.click(screen.getByRole('button', { name: /check in/i }));

    expect(mockNavigate).toHaveBeenCalledWith({
      to: '/custom/check-in',
      templateParams: { patientUuid: appointment.patient.uuid, appointmentUuid: appointment.uuid },
    });
    expect(mockShowModal).not.toHaveBeenCalled();
  });

  it('renders nothing when completed without a reconcilable visit', () => {
    appointment.status = AppointmentStatus.COMPLETED;

    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
      checkInButton: { enabled: true, showIfActiveVisit: false, customUrl: '' },
      checkOutButton: { enabled: true, customUrl: '' },
    });

    mockUseTodaysVisits.mockReturnValue({
      visits: [
        {
          patient: { uuid: appointment.patient.uuid },
          startDatetime: new Date().toISOString(),
          stopDatetime: new Date().toISOString(),
          uuid: '',
        },
      ],
      error: null,
      isLoading: false,
      mutateVisit: vi.fn(),
    });

    const { container } = render(<AppointmentActions {...defaultProps} />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(container.firstChild?.firstChild).toBeNull();
  });

  it('offers checkout reconciliation when a completed appointment still has an active visit', () => {
    appointment.status = AppointmentStatus.COMPLETED;
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
      checkInButton: { enabled: true, showIfActiveVisit: false, customUrl: '' },
      checkOutButton: { enabled: true, customUrl: '' },
    });
    const loaded = { visits: [activeVisit()], error: null, isLoading: false, mutateVisit: vi.fn() };
    mockUseTodaysVisits.mockReturnValue(loaded);

    const { rerender } = render(<AppointmentActions {...defaultProps} />);
    expect(screen.getByRole('button', { name: 'Regularizar cierre' })).toBeInTheDocument();

    mockUseTodaysVisits.mockReturnValue({ ...loaded, error: new Error('Lost connection') });
    rerender(<AppointmentActions {...defaultProps} />);
    expect(screen.queryByRole('button', { name: 'Regularizar cierre' })).not.toBeInTheDocument();
  });

  it('does not offer checkout reconciliation for an unrelated active visit', () => {
    appointment.status = AppointmentStatus.COMPLETED;
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
      checkInButton: { enabled: true, showIfActiveVisit: false, customUrl: '' },
      checkOutButton: { enabled: true, customUrl: '' },
    });
    mockUseTodaysVisits.mockReturnValue({
      visits: [activeVisit('another-appointment-uuid')],
      error: null,
      isLoading: false,
      mutateVisit: vi.fn(),
    });

    render(<AppointmentActions {...defaultProps} />);

    expect(screen.queryByRole('button', { name: 'Regularizar cierre' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('does not offer checkout or admission reconciliation for a past arrival', () => {
    const pastArrival = {
      ...appointment,
      status: AppointmentStatus.CHECKEDIN,
      startDateTime: new Date(Date.now() - 2 * 86_400_000).toISOString(),
    };
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
      checkOutButton: { enabled: true, customUrl: '' },
    });
    mockUseTodaysVisits.mockReturnValue({ visits: [], error: null, isLoading: false, mutateVisit: vi.fn() });

    render(<AppointmentActions {...defaultProps} appointment={pastArrival} />);

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('renders finish care button when active visit exists', () => {
    appointment.status = AppointmentStatus.CHECKEDIN;

    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
      checkInButton: { enabled: true, showIfActiveVisit: false, customUrl: '' },
      checkOutButton: { enabled: true, customUrl: '' },
    });

    mockUseTodaysVisits.mockReturnValue({
      visits: [activeVisit()],
      error: null,
      isLoading: false,
      mutateVisit: vi.fn(),
    });

    render(<AppointmentActions {...defaultProps} />);
    expect(screen.getByText(/finish care/i)).toBeInTheDocument();
  });

  it.each(['app:home.citas', 'app:home.citas.editar.finalizarAtencion'])(
    'does not offer checkout without %s',
    (missingPrivilege) => {
      appointment.status = AppointmentStatus.CHECKEDIN;
      mockUserHasAccess.mockImplementation((requiredPrivileges) =>
        Array.isArray(requiredPrivileges) ? !requiredPrivileges.includes(missingPrivilege) : true,
      );
      mockUseConfig.mockReturnValue({
        ...getDefaultsFromConfigSchema(configSchema),
        checkInButton: { enabled: true, showIfActiveVisit: false, customUrl: '' },
        checkOutButton: { enabled: true, customUrl: '' },
      });
      mockUseTodaysVisits.mockReturnValue({
        visits: [activeVisit()],
        error: null,
        isLoading: false,
        mutateVisit: vi.fn(),
      });

      render(<AppointmentActions {...defaultProps} />);

      expect(screen.queryByRole('button', { name: /finish care/i })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Regularizar cierre' })).not.toBeInTheDocument();
    },
  );

  it('shows a verifying indicator instead of definitive actions while visits load', () => {
    appointment.status = AppointmentStatus.CHECKEDIN;
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
      checkInButton: { enabled: true, showIfActiveVisit: false, customUrl: '' },
      checkOutButton: { enabled: true, customUrl: '' },
    });
    mockUseTodaysVisits.mockReturnValue({
      visits: [],
      error: null,
      isLoading: true,
      mutateVisit: vi.fn(),
    });

    render(<AppointmentActions {...defaultProps} />);

    expect(screen.getByText(/verificando consulta/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /finish care/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /regularizar admisión/i })).not.toBeInTheDocument();
  });

  it('does not report an orphan admission when active visits fail to load', () => {
    appointment.status = AppointmentStatus.CHECKEDIN;
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
      checkInButton: { enabled: true, showIfActiveVisit: false, customUrl: '' },
      checkOutButton: { enabled: true, customUrl: '' },
    });
    mockUseTodaysVisits.mockReturnValue({
      visits: [],
      error: new Error('visit lookup failed'),
      isLoading: false,
      mutateVisit: vi.fn(),
    });

    render(<AppointmentActions {...defaultProps} />);

    expect(screen.getByRole('button', { name: /finish care/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /regularizar admisión/i })).not.toBeInTheDocument();
  });

  it('renders check-in button when active visit exists and showIfActiveVisit is true', () => {
    appointment.status = AppointmentStatus.SCHEDULED;

    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
      checkInButton: { enabled: true, showIfActiveVisit: true, customUrl: '' },
    });

    mockUseTodaysVisits.mockReturnValue({
      visits: [
        {
          patient: { uuid: appointment.patient.uuid },
          startDatetime: new Date().toISOString(),
          stopDatetime: null,
          uuid: 'test-visit-uuid',
        },
      ],
      mutateVisit: vi.fn(),
      error: null,
      isLoading: false,
    });

    render(<AppointmentActions {...defaultProps} />);
    expect(screen.getByRole('button', { name: /check in/i })).toBeInTheDocument();
  });

  it('does not render check-in button when active visit exists and showIfActiveVisit is false', () => {
    appointment.status = AppointmentStatus.SCHEDULED;

    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
      checkInButton: { enabled: true, showIfActiveVisit: false, customUrl: '' },
    });

    mockUseTodaysVisits.mockReturnValue({
      visits: [
        {
          patient: { uuid: appointment.patient.uuid },
          startDatetime: new Date().toISOString(),
          stopDatetime: null,
          uuid: 'test-visit-uuid',
        },
      ],
      mutateVisit: vi.fn(),
      error: null,
      isLoading: false,
    });

    render(<AppointmentActions {...defaultProps} />);
    expect(screen.queryByRole('button', { name: /check in/i })).not.toBeInTheDocument();
  });

  it('does not offer check-in for a missed appointment', () => {
    appointment.status = AppointmentStatus.MISSED;
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
      checkInButton: { enabled: true, showIfActiveVisit: true, customUrl: '' },
      checkOutButton: { enabled: true, customUrl: '' },
    });
    mockUseTodaysVisits.mockReturnValue({
      visits: [],
      mutateVisit: vi.fn(),
      error: null,
      isLoading: false,
    });

    render(<AppointmentActions {...defaultProps} />);

    expect(screen.queryByRole('button', { name: /check in/i })).not.toBeInTheDocument();
  });
});
