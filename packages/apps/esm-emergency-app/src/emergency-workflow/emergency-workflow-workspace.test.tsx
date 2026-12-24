import {
  getDefaultsFromConfigSchema,
  getUserFacingErrorMessage,
  showSnackbar,
  useConfig,
} from '@openmrs/esm-framework';
import { safeCopyFinanciadorToVisit } from '@openmrs/esm-patient-common-lib';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type Config, configSchema } from '../config-schema';
import {
  createEmergencyQueueEntry,
  EMERGENCY_QUEUE_ENTRY_CREATION_CONFLICT,
  EMERGENCY_QUEUE_ENTRY_CREATION_UNVERIFIED,
  useMutateEmergencyQueueEntries,
} from '../resources/emergency.resource';
import EmergencyWorkflowWorkspace from './emergency-workflow-workspace';
import { useEmergencyVisit } from './hooks/useEmergencyVisit';

vi.mock('@openmrs/esm-patient-common-lib', async () => ({
  ...(await vi.importActual('@openmrs/esm-patient-common-lib')),
  safeCopyFinanciadorToVisit: vi.fn(),
}));

vi.mock('../resources/emergency.resource', async () => ({
  ...(await vi.importActual('../resources/emergency.resource')),
  createEmergencyQueueEntry: vi.fn(),
  useMutateEmergencyQueueEntries: vi.fn(),
}));
vi.mock('./hooks/useEmergencyVisit', async () => ({
  ...(await vi.importActual('./hooks/useEmergencyVisit')),
  useEmergencyVisit: vi.fn(),
}));
vi.mock('./patient-search-registration.component', () => ({
  default: ({ onPatientQueued }) => {
    const patient = {
      uuid: 'patient-uuid',
      display: 'Emergency patient',
      emergencyRegistrationContext: {
        arrivalDateTime: '2026-08-12T14:00:00.000Z',
        administrativeNotes: 'Ingreso por SAMU',
      },
    };
    return (
      <>
        <button type="button" onClick={() => onPatientQueued('patient-uuid', patient, 'urgency')}>
          Queue patient
        </button>
        <button type="button" onClick={() => onPatientQueued('patient-uuid', patient, 'emergency')}>
          Attend patient
        </button>
      </>
    );
  },
}));

const mockCreateEmergencyQueueEntry = vi.mocked(createEmergencyQueueEntry);
const mockGetUserFacingErrorMessage = vi.mocked(getUserFacingErrorMessage);
const mockSafeCopyFinanciadorToVisit = vi.mocked(safeCopyFinanciadorToVisit);
const mockShowSnackbar = vi.mocked(showSnackbar);
const getOrCreateEmergencyVisit = vi.fn();
const mutateEmergencyQueueEntries = vi.fn();

const config = getDefaultsFromConfigSchema(configSchema) as Config;
const { concepts, emergencyAttentionQueueUuid, emergencyTriageQueueUuid, queueStatuses } = config;

function renderWorkspace() {
  render(
    <EmergencyWorkflowWorkspace
      closeWorkspace={vi.fn()}
      closeWorkspaceWithSavedChanges={vi.fn()}
      promptBeforeClosing={vi.fn()}
      setTitle={vi.fn()}
    />,
  );
  return userEvent.setup();
}

describe('EmergencyWorkflowWorkspace', () => {
  beforeEach(() => {
    vi.mocked(useConfig<Config>).mockReturnValue(config);
    vi.mocked(useEmergencyVisit).mockReturnValue({ getOrCreateEmergencyVisit });
    vi.mocked(useMutateEmergencyQueueEntries).mockReturnValue({ mutateEmergencyQueueEntries });
    getOrCreateEmergencyVisit.mockResolvedValue('visit-uuid');
    mockCreateEmergencyQueueEntry.mockReset();
    mockSafeCopyFinanciadorToVisit.mockResolvedValue({ ok: true } as never);
    mockGetUserFacingErrorMessage.mockImplementation(
      (error, fallback, options) => options?.codeMessages?.[(error as { code?: string }).code] ?? fallback,
    );
  });

  it('sends to the triage queue whoever can wait, and says so', async () => {
    const user = renderWorkspace();
    await user.click(screen.getByRole('button', { name: 'Queue patient' }));

    expect(await screen.findByText('Paciente agregado a la cola de triaje')).toBeInTheDocument();
    expect(screen.getByText('Emergency patient')).toBeInTheDocument();
    expect(getOrCreateEmergencyVisit).toHaveBeenCalledWith(
      'patient-uuid',
      '2026-08-12T14:00:00.000Z',
      'Ingreso por SAMU',
    );
    expect(mockCreateEmergencyQueueEntry).toHaveBeenCalledWith(
      'patient-uuid',
      'visit-uuid',
      concepts.urgencyConceptUuid,
      queueStatuses.waitingUuid,
      emergencyTriageQueueUuid,
    );
    expect(mutateEmergencyQueueEntries).toHaveBeenCalled();
    expect(mockShowSnackbar).not.toHaveBeenCalled();
  });

  it('sends straight to the attention, as Priority I, whoever is at risk of death', async () => {
    const user = renderWorkspace();
    await user.click(screen.getByRole('button', { name: 'Attend patient' }));

    expect(await screen.findByText('Paciente enviado a atención inmediata')).toBeInTheDocument();
    expect(mockCreateEmergencyQueueEntry).toHaveBeenCalledWith(
      'patient-uuid',
      'visit-uuid',
      concepts.priorityIConceptUuid,
      queueStatuses.inServiceUuid,
      emergencyAttentionQueueUuid,
    );
  });

  it('does not queue the patient when the visit cannot be prepared', async () => {
    getOrCreateEmergencyVisit.mockRejectedValue(new TypeError('network unavailable'));
    const user = renderWorkspace();
    await user.click(screen.getByRole('button', { name: 'Queue patient' }));

    await waitFor(() =>
      expect(mockShowSnackbar).toHaveBeenCalledWith({
        title: 'Error al crear visita',
        subtitle: 'No se pudo preparar una visita segura para la atención de emergencia.',
        kind: 'error',
      }),
    );
    expect(mockShowSnackbar).toHaveBeenCalledOnce();
    expect(mockCreateEmergencyQueueEntry).not.toHaveBeenCalled();
    expect(mockSafeCopyFinanciadorToVisit).not.toHaveBeenCalled();
  });

  it('changes nothing when the professional decides not to close the visit of another service', async () => {
    getOrCreateEmergencyVisit.mockResolvedValue(null);
    const user = renderWorkspace();
    await user.click(screen.getByRole('button', { name: 'Queue patient' }));

    await waitFor(() => expect(getOrCreateEmergencyVisit).toHaveBeenCalledOnce());
    expect(mockCreateEmergencyQueueEntry).not.toHaveBeenCalled();
    expect(mockShowSnackbar).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Queue patient' })).toBeInTheDocument();
  });

  it.each([
    [EMERGENCY_QUEUE_ENTRY_CREATION_CONFLICT, 'El paciente ya está en una cola de emergencia. Búsquelo en la lista.'],
    [
      EMERGENCY_QUEUE_ENTRY_CREATION_UNVERIFIED,
      'No se pudo confirmar el ingreso a la cola. Revise la lista antes de volver a intentarlo.',
    ],
    ['ANOTHER_FAILURE', 'La visita quedó registrada pero el paciente no entró a la cola. Vuelva a intentarlo.'],
  ])('explains the failure %s and refreshes the list', async (code, subtitle) => {
    mockCreateEmergencyQueueEntry.mockRejectedValue(Object.assign(new Error('synthetic failure'), { code }));
    const user = renderWorkspace();
    await user.click(screen.getByRole('button', { name: 'Queue patient' }));

    await waitFor(() =>
      expect(mockShowSnackbar).toHaveBeenCalledWith(expect.objectContaining({ kind: 'error', subtitle })),
    );
    expect(mutateEmergencyQueueEntries).toHaveBeenCalled();
    expect(screen.queryByText('Paciente agregado a la cola de triaje')).not.toBeInTheDocument();
  });
});
