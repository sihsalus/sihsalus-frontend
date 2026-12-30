import {
  getDefaultsFromConfigSchema,
  getUserFacingErrorMessage,
  showSnackbar,
  useConfig,
} from '@openmrs/esm-framework';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import dayjs from 'dayjs';
import { type Config, configSchema } from '../config-schema';
import type { TriageVitals } from '../emergency-workflow/utils';
import {
  EMERGENCY_QUEUE_ENTRY_ALREADY_ENDED,
  EMERGENCY_QUEUE_ENTRY_TRANSITION_UNVERIFIED,
  type EmergencyQueueEntry,
  transitionEmergencyQueueEntry,
  useMutateEmergencyQueueEntries,
} from '../resources/emergency.resource';
import { useTriageVitals } from '../resources/triage-vitals.resource';
import AssignPriorityModal from './assign-priority.modal';

vi.mock('../resources/emergency.resource', async () => ({
  ...(await vi.importActual('../resources/emergency.resource')),
  transitionEmergencyQueueEntry: vi.fn(),
  useMutateEmergencyQueueEntries: vi.fn(),
}));
vi.mock('../resources/triage-vitals.resource', () => ({ useTriageVitals: vi.fn() }));

const mockGetUserFacingErrorMessage = vi.mocked(getUserFacingErrorMessage);
const mockShowSnackbar = vi.mocked(showSnackbar);
const mockTransition = vi.mocked(transitionEmergencyQueueEntry);
const mockUseTriageVitals = vi.mocked(useTriageVitals);
const mutateEmergencyQueueEntries = vi.fn();

const config = getDefaultsFromConfigSchema(configSchema) as Config;
const { concepts, emergencyAttentionQueueUuid, emergencyTriageQueueUuid, queueStatuses } = config;

const normalVitals: TriageVitals = {
  systolicBp: 118,
  diastolicBp: 76,
  heartRate: 78,
  respiratoryRate: 16,
  oxygenSaturation: 98,
  temperature: 36.8,
};

const inTriage = {
  uuid: 'queue-entry',
  patient: {
    uuid: 'patient',
    display: 'ROSA QUISPE',
    person: { gender: 'F', birthdate: getBirthdate(40, 'year') },
  },
  visit: { uuid: 'visit' },
  queue: { uuid: emergencyTriageQueueUuid },
  status: { uuid: queueStatuses.inServiceUuid },
  priority: { uuid: concepts.urgencyConceptUuid, display: 'Urgencia' },
  startedAt: '2026-08-12T14:00:00.000Z',
} as EmergencyQueueEntry;
const inAttention: EmergencyQueueEntry = {
  ...inTriage,
  queue: { ...inTriage.queue, uuid: emergencyAttentionQueueUuid },
  priority: { uuid: concepts.priorityIIConceptUuid, display: 'Prioridad II' },
  priorityComment: 'Dolor abdominal',
};

function getBirthdate(age: number, unit: 'month' | 'year') {
  return dayjs().subtract(age, unit).subtract(1, 'day').format('YYYY-MM-DDT00:00:00.000-0500');
}

function mockVitals(vitals: TriageVitals, changes: Partial<ReturnType<typeof useTriageVitals>> = {}) {
  mockUseTriageVitals.mockReturnValue({
    earlierTimes: {},
    hasFailed: false,
    isLoading: false,
    recordedAt: Object.keys(vitals).length ? '2026-08-12T14:10:00.000Z' : null,
    vitals,
    ...changes,
  });
}

function renderModal(queueEntry = inTriage) {
  const closeModal = vi.fn();
  render(<AssignPriorityModal closeModal={closeModal} queueEntry={queueEntry} />);
  return { closeModal, user: userEvent.setup() };
}

const getReason = () => screen.getByRole('textbox', { name: 'Motivo de consulta' });
const getPriority = (level: string) => screen.getByRole('radio', { name: new RegExp(`^Prioridad ${level}(?![IV])`) });
const getExplanation = () => screen.queryByRole('textbox', { name: /menos urgente/ });
const sendToAttention = { name: 'Enviar a atención' };

describe('AssignPriorityModal', () => {
  beforeEach(() => {
    vi.mocked(useConfig<Config>).mockReturnValue(config);
    vi.mocked(useMutateEmergencyQueueEntries).mockReturnValue({ mutateEmergencyQueueEntries });
    mockGetUserFacingErrorMessage.mockImplementation(
      (error, fallback, options) => options?.codeMessages?.[(error as { code?: string }).code] ?? fallback,
    );
    mockTransition.mockReset();
    mockVitals(normalVitals);
  });

  it('suggests the priority of the vital signs, says why and sends the patient to the attention', async () => {
    mockVitals({ ...normalVitals, heartRate: 155, systolicBp: 80 });
    const { closeModal, user } = renderModal();

    expect(screen.getByRole('heading', { name: 'Asignar prioridad' })).toBeInTheDocument();
    expect(screen.getByText('ROSA QUISPE')).toBeInTheDocument();
    expect(screen.getByText('Se sugiere Prioridad I')).toBeInTheDocument();
    expect(screen.getByText('Frecuencia cardíaca (lpm): 155')).toBeInTheDocument();
    expect(getPriority('I')).toBeChecked();

    await user.type(getReason(), ' Palpitaciones ');
    await user.click(screen.getByRole('button', sendToAttention));

    await waitFor(() => expect(closeModal).toHaveBeenCalledOnce());
    expect(mockTransition).toHaveBeenCalledWith({
      queueEntryToTransition: 'queue-entry',
      newPriority: concepts.priorityIConceptUuid,
      newPriorityComment: 'Palpitaciones',
      newQueue: emergencyAttentionQueueUuid,
      newStatus: queueStatuses.waitingUuid,
    });
    expect(mockShowSnackbar).toHaveBeenCalledWith(expect.objectContaining({ kind: 'success' }));
    expect(mutateEmergencyQueueEntries).toHaveBeenCalled();
  });

  it('suggests the priority that the standard gives to the reason for the visit', async () => {
    const { user } = renderModal();
    expect(screen.getByText(/Sin prioridad sugerida/)).toBeInTheDocument();

    await user.type(getReason(), 'hemopt');
    await user.click(
      within(screen.getByRole('list', { name: 'Problemas que coinciden' })).getByRole('button', { name: /Hemoptisis/ }),
    );

    expect(getReason()).toHaveValue('Hemoptisis');
    expect(screen.getByText('Se sugiere Prioridad II')).toBeInTheDocument();
    expect(getPriority('II')).toBeChecked();
    expect(screen.queryByRole('list', { name: 'Problemas que coinciden' })).not.toBeInTheDocument();
  });

  it('suggests Priority V for what is not urgent', async () => {
    const { user } = renderModal();
    await user.type(getReason(), 'Resfrío común');
    expect(screen.getByText('Se sugiere Prioridad V')).toBeInTheDocument();
    expect(getPriority('V')).toBeChecked();
    expect(getExplanation()).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', sendToAttention));
    await waitFor(() =>
      expect(mockTransition).toHaveBeenCalledWith(
        expect.objectContaining({ newPriority: '8f320b10-7e06-45c7-b9c4-5a0c61a93f3e' }),
      ),
    );
  });

  it('does not suggest anything because the vital signs are normal, and asks for what is missing', async () => {
    const { closeModal, user } = renderModal();
    for (const level of ['I', 'II', 'III', 'IV', 'V']) expect(getPriority(level)).not.toBeChecked();

    await user.click(screen.getByRole('button', sendToAttention));

    expect(screen.getByText('Escriba el motivo de consulta.')).toBeInTheDocument();
    expect(screen.getByText('Elija una prioridad.')).toBeInTheDocument();
    expect(getReason()).toHaveFocus();
    expect(mockTransition).not.toHaveBeenCalled();
    expect(closeModal).not.toHaveBeenCalled();
  });

  it('lets the professional choose a less urgent priority, with an explanation', async () => {
    mockVitals({ ...normalVitals, respiratoryRate: 26 });
    const { user } = renderModal();
    await user.type(getReason(), 'Ansiedad');
    expect(getPriority('II')).toBeChecked();
    expect(getExplanation()).not.toBeInTheDocument();

    await user.click(getPriority('III'));
    await user.click(screen.getByRole('button', sendToAttention));
    expect(screen.getByText('Escriba por qué.')).toBeInTheDocument();
    expect(getExplanation()).toHaveFocus();
    expect(mockTransition).not.toHaveBeenCalled();

    await user.type(getExplanation(), 'Respira mejor al calmarse');
    await user.click(screen.getByRole('button', sendToAttention));

    await waitFor(() =>
      expect(mockTransition).toHaveBeenCalledWith(
        expect.objectContaining({
          newPriority: concepts.priorityIIIConceptUuid,
          newPriorityComment: 'Ansiedad\nMenos urgente que Prioridad II: Respira mejor al calmarse',
        }),
      ),
    );
  });

  it('does not ask to explain a more urgent priority', async () => {
    mockVitals({ ...normalVitals, respiratoryRate: 26 });
    const { user } = renderModal();
    await user.click(getPriority('I'));
    expect(getExplanation()).not.toBeInTheDocument();
  });

  it('does not delay a patient in Priority I to write the reason', async () => {
    const { user } = renderModal();
    await user.click(getPriority('I'));
    await user.click(screen.getByRole('button', sendToAttention));
    await waitFor(() =>
      expect(mockTransition).toHaveBeenCalledWith(expect.objectContaining({ newPriorityComment: '' })),
    );
  });

  describe('when the patient is already in the attention queue', () => {
    it('changes the priority without moving the patient', async () => {
      const { closeModal, user } = renderModal(inAttention);
      expect(screen.getByRole('heading', { name: 'Cambiar prioridad' })).toBeInTheDocument();
      expect(getReason()).toHaveValue('Dolor abdominal');
      expect(getPriority('II')).toBeChecked();

      await user.click(getPriority('I'));
      await user.click(screen.getByRole('button', { name: 'Guardar prioridad' }));

      await waitFor(() => expect(closeModal).toHaveBeenCalledOnce());
      expect(mockTransition).toHaveBeenCalledWith({
        queueEntryToTransition: 'queue-entry',
        newPriority: concepts.priorityIConceptUuid,
        newPriorityComment: 'Dolor abdominal',
      });
    });

    it('asks to explain a priority less urgent than the current one', async () => {
      const { user } = renderModal(inAttention);
      await user.click(getPriority('IV'));
      expect(getExplanation()).toBeInTheDocument();
    });
  });

  describe('assesses the vital signs by age', () => {
    const getChild = (age: number) => ({
      ...inTriage,
      patient: { ...inTriage.patient, person: { ...inTriage.patient.person, birthdate: getBirthdate(age, 'month') } },
    });

    it('finds nothing urgent in a healthy infant', () => {
      mockVitals({ respiratoryRate: 36, oxygenSaturation: 98, systolicBp: 90, heartRate: 130, temperature: 37 });
      renderModal(getChild(8));
      expect(screen.getByText(/Sin prioridad sugerida/)).toBeInTheDocument();
    });

    it('suggests Priority II for a newborn with fever', () => {
      mockVitals({ temperature: 38.2 });
      renderModal(getChild(1));
      expect(screen.getByText('Se sugiere Prioridad II')).toBeInTheDocument();
      expect(screen.getByText('Temperatura (°C): 38.2')).toBeInTheDocument();
    });
  });

  it('says when a sign is from before the last record', () => {
    mockVitals(
      { ...normalVitals, glasgowComaScale: 8 },
      { earlierTimes: { glasgowComaScale: '2026-08-12T13:50:00.000Z' } },
    );
    renderModal();
    expect(screen.getAllByText(/Medido:/)).toHaveLength(2);
    expect(screen.getByText(/Escala de Glasgow: 8\. Medido:/)).toBeInTheDocument();
  });

  it('says which vital signs are missing', () => {
    mockVitals({ heartRate: 78, temperature: 36.8 });
    renderModal();
    expect(screen.getByText(/^Falta medir/)).toHaveTextContent(
      'Falta medir: Frecuencia respiratoria (rpm), Saturación O₂ (%), Presión sistólica (mmHg)',
    );
  });

  it('allows assigning the priority when the vital signs cannot be read', () => {
    mockVitals({}, { hasFailed: true });
    renderModal();
    expect(screen.getByText('No se pudieron leer los signos vitales')).toBeInTheDocument();
    expect(screen.getByRole('button', sendToAttention)).toBeEnabled();
  });

  it.each([
    [EMERGENCY_QUEUE_ENTRY_ALREADY_ENDED, 'Otra persona ya movió o atendió a este paciente. Revise la lista.', true],
    [
      EMERGENCY_QUEUE_ENTRY_TRANSITION_UNVERIFIED,
      'No se pudo confirmar el cambio. Revise la lista antes de repetirlo.',
      false,
    ],
  ])('explains the failure %s and refreshes the list', async (code, subtitle, isClosed) => {
    mockTransition.mockRejectedValue(Object.assign(new Error('synthetic failure'), { code }));
    const { closeModal, user } = renderModal();
    await user.click(getPriority('I'));
    await user.click(screen.getByRole('button', sendToAttention));

    await waitFor(() =>
      expect(mockShowSnackbar).toHaveBeenCalledWith(expect.objectContaining({ kind: 'error', subtitle })),
    );
    expect(closeModal).toHaveBeenCalledTimes(isClosed ? 1 : 0);
    expect(mutateEmergencyQueueEntries).toHaveBeenCalled();
    expect(screen.getByRole('button', sendToAttention)).toBeEnabled();
  });
});
