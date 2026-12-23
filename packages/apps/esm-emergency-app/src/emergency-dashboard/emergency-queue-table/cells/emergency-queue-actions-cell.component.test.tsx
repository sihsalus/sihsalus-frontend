import {
  getDefaultsFromConfigSchema,
  launchWorkspace,
  launchWorkspace2,
  showModal,
  showSnackbar,
  useConfig,
  userHasAccess,
  useSession,
} from '@openmrs/esm-framework';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type Config, configSchema } from '../../../config-schema';
import { MODALS, WORKSPACES } from '../../../constants';
import { type EmergencyQueueEntry, updateEmergencyQueueEntry } from '../../../resources/emergency.resource';
import { EmergencyQueueActionsCell } from './emergency-queue-actions-cell.component';

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));

vi.mock('../../../resources/emergency.resource', async () => ({
  ...(await vi.importActual('../../../resources/emergency.resource')),
  updateEmergencyQueueEntry: vi.fn(),
  useMutateEmergencyQueueEntries: () => ({ mutateEmergencyQueueEntries: refresh }),
}));

const mockLaunchWorkspace2 = vi.mocked(launchWorkspace2);
const mockUseConfig = vi.mocked(useConfig<Config>);
const mockUseSession = vi.mocked(useSession);
const mockUserHasAccess = vi.mocked(userHasAccess);
const mockUpdateEmergencyQueueEntry = vi.mocked(updateEmergencyQueueEntry);

const triageEncounterTypeUuid = 'triage-encounter-type-uuid';
const triageQueueUuid = 'triage-queue-uuid';
const inServiceStatusUuid = 'in-service-status-uuid';

const config: Config = {
  ...(getDefaultsFromConfigSchema(configSchema) as Config),
  emergencyTriageQueueUuid: triageQueueUuid,
  queueStatuses: {
    ...(getDefaultsFromConfigSchema(configSchema) as Config).queueStatuses,
    inServiceUuid: inServiceStatusUuid,
  },
  triageEncounter: {
    ...(getDefaultsFromConfigSchema(configSchema) as Config).triageEncounter,
    encounterTypeUuid: triageEncounterTypeUuid,
  },
};

const queueEntry = {
  uuid: 'queue-entry-uuid',
  patient: {
    uuid: 'patient-uuid',
    display: 'Test Patient',
  },
  priority: {
    uuid: 'priority-uuid',
    display: 'Priority I',
  },
  status: {
    uuid: inServiceStatusUuid,
    display: 'In service',
  },
  queue: {
    uuid: triageQueueUuid,
    display: 'Triage',
  },
  visit: {
    uuid: 'visit-uuid',
    display: 'Visit',
    startDatetime: '2026-06-11T10:00:00.000Z',
    encounters: [],
  },
  startedAt: '2026-06-11T10:00:00.000Z',
  sortWeight: 1,
} satisfies EmergencyQueueEntry;

const triage = { uuid: 'triage', encounterType: { uuid: triageEncounterTypeUuid }, voided: false };
const triagedEntry = {
  ...queueEntry,
  visit: { ...queueEntry.visit, encounters: [triage] },
} as unknown as EmergencyQueueEntry;
const attendedEntry: EmergencyQueueEntry = {
  ...triagedEntry,
  queue: { uuid: 'attention-queue', display: 'Attention' },
};

async function openMenu(entry: EmergencyQueueEntry) {
  const user = userEvent.setup();
  render(<EmergencyQueueActionsCell queueEntry={entry} />);
  await user.click(screen.getByRole('button', { name: 'Más acciones para Test Patient' }));
  return user;
}

describe('EmergencyQueueActionsCell', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseConfig.mockReturnValue(config);
    mockUseSession.mockReturnValue({ user: { uuid: 'user-1' } } as ReturnType<typeof useSession>);
    mockUserHasAccess.mockReturnValue(true);
  });

  it('opens the shared vitals workspace with the triage encounter type override', async () => {
    const user = userEvent.setup();

    render(<EmergencyQueueActionsCell queueEntry={queueEntry} />);

    await user.click(screen.getByRole('button', { name: /triaje/i }));

    expect(mockLaunchWorkspace2).toHaveBeenCalledWith(
      WORKSPACES.TRIAGE_VITALS_FORM,
      expect.objectContaining({
        encounterTypeUuid: triageEncounterTypeUuid,
        expectedVisitTypeUuid: config.emergencyVisitTypeUuid,
        locationUuid: config.emergencyLocationUuid,
        onVitalsSaved: expect.any(Function),
        profile: 'emergency-triage',
      }),
      null,
      { patientUuid: queueEntry.patient.uuid },
    );
  });

  it('uses the canonical emergency triage default with the emergency profile and UPSS', async () => {
    const user = userEvent.setup();
    const defaults = getDefaultsFromConfigSchema(configSchema) as Config;
    mockUseConfig.mockReturnValue({ ...config, triageEncounter: defaults.triageEncounter });

    render(<EmergencyQueueActionsCell queueEntry={queueEntry} />);
    await user.click(screen.getByRole('button', { name: /triaje/i }));

    expect(mockLaunchWorkspace2).toHaveBeenCalledWith(
      WORKSPACES.TRIAGE_VITALS_FORM,
      expect.objectContaining({
        encounterTypeUuid: '978deb64-358e-4c78-bbb0-04cea73df805',
        expectedVisitTypeUuid: defaults.emergencyVisitTypeUuid,
        locationUuid: defaults.emergencyLocationUuid,
        profile: 'emergency-triage',
      }),
      null,
      { patientUuid: queueEntry.patient.uuid },
    );
  });

  it('asks for the priority of a patient who already has vital signs', async () => {
    const user = userEvent.setup();
    render(<EmergencyQueueActionsCell queueEntry={triagedEntry} />);

    await user.click(screen.getByRole('button', { name: 'Asignar prioridad' }));

    expect(vi.mocked(showModal)).toHaveBeenCalledWith(
      MODALS.ASSIGN_PRIORITY,
      expect.objectContaining({ queueEntry: triagedEntry }),
    );
    expect(mockLaunchWorkspace2).not.toHaveBeenCalled();
  });

  it('keeps the tooltip of the menu short, so that it does not cover the next step', () => {
    render(<EmergencyQueueActionsCell queueEntry={queueEntry} />);
    expect(screen.getByRole('tooltip', { hidden: true })).toHaveTextContent(/^Más acciones$/);
  });

  it('lets assign the priority before the vital signs, for whoever cannot wait', async () => {
    const user = await openMenu(queueEntry);
    await user.click(screen.getByText('Asignar prioridad'));
    expect(vi.mocked(showModal)).toHaveBeenCalledWith(MODALS.ASSIGN_PRIORITY, expect.objectContaining({ queueEntry }));
  });

  it('continues the attention of a patient in service', async () => {
    const user = userEvent.setup();
    render(<EmergencyQueueActionsCell queueEntry={attendedEntry} />);
    await user.click(screen.getByRole('button', { name: 'Registrar atención' }));
    expect(vi.mocked(launchWorkspace)).toHaveBeenCalledWith(WORKSPACES.ATTENTION_FORM, { queueEntry: attendedEntry });
  });

  it('offers to complete triage in the attention only when it is pending', async () => {
    await openMenu(attendedEntry);
    expect(screen.queryByText('Completar triaje')).not.toBeInTheDocument();
    expect(screen.getByText('Cambiar prioridad')).toBeInTheDocument();
  });

  it('records the triage that is pending in the attention', async () => {
    const user = await openMenu({ ...attendedEntry, visit: queueEntry.visit });
    await user.click(screen.getByText('Completar triaje'));
    expect(mockLaunchWorkspace2).toHaveBeenCalledWith(
      WORKSPACES.TRIAGE_VITALS_FORM,
      expect.objectContaining({ encounterTypeUuid: triageEncounterTypeUuid }),
      null,
      { patientUuid: queueEntry.patient.uuid },
    );
  });

  it('returns the patient to waiting', async () => {
    mockUpdateEmergencyQueueEntry.mockResolvedValue(undefined);
    const user = await openMenu(attendedEntry);
    await user.click(screen.getByText('Devolver a espera'));

    expect(mockUpdateEmergencyQueueEntry).toHaveBeenCalledWith(attendedEntry.uuid, {
      statusUuid: config.queueStatuses.waitingUuid,
    });
    await waitFor(() => expect(showSnackbar).toHaveBeenCalledWith(expect.objectContaining({ kind: 'success' })));
    expect(refresh).toHaveBeenCalledOnce();
  });

  it('says that the patient was not returned to waiting', async () => {
    mockUpdateEmergencyQueueEntry.mockRejectedValue(new Error('synthetic failure'));
    const user = await openMenu(attendedEntry);
    await user.click(screen.getByText('Devolver a espera'));

    await waitFor(() =>
      expect(showSnackbar).toHaveBeenCalledWith(
        expect.objectContaining({ kind: 'error', title: 'No se cambió el estado' }),
      ),
    );
    expect(refresh).toHaveBeenCalledOnce();
  });

  it('only lets consult without the privilege to change the queue', async () => {
    mockUserHasAccess.mockReturnValue(false);
    await openMenu(attendedEntry);

    expect(screen.queryByRole('button', { name: 'Registrar atención' })).not.toBeInTheDocument();
    expect(screen.getByText('Ver historia clínica')).toBeInTheDocument();
    for (const action of ['Cambiar prioridad', 'Devolver a espera', 'Retirar de la cola']) {
      expect(screen.queryByText(action)).not.toBeInTheDocument();
    }
  });
});
