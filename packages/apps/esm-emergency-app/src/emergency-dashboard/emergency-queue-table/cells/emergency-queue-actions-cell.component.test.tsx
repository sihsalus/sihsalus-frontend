import { launchWorkspace2, showModal, showSnackbar, useConfig, userHasAccess } from '@openmrs/esm-framework';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mockConfig, mockQueueEntry } from '../../../../test-utils/queue-entry';
import type { Config } from '../../../config-schema';
import { MODALS, patientIdentityPrintPrivilege, WORKSPACES } from '../../../constants';
import { type EmergencyQueueEntry, updateEmergencyQueueEntry } from '../../../resources/emergency.resource';
import type { Stage } from '../../../utils/stage';
import { EmergencyQueueActionsCell } from './emergency-queue-actions-cell.component';

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));

vi.mock('../../../resources/emergency.resource', async () => ({
  ...(await vi.importActual('../../../resources/emergency.resource')),
  updateEmergencyQueueEntry: vi.fn(),
  useMutateEmergencyQueueEntries: () => ({ mutateEmergencyQueueEntries: refresh }),
}));

const mockShowModal = vi.mocked(showModal);
const mockUpdateEmergencyQueueEntry = vi.mocked(updateEmergencyQueueEntry);

const getRecord = (encounterTypeUuid: string) => ({
  uuid: `record of ${encounterTypeUuid}`,
  encounterType: { uuid: encounterTypeUuid },
  voided: false,
});

function getPatient(stage: Stage, { hasAttention = false, hasTriage = false } = {}): EmergencyQueueEntry {
  const patient = mockQueueEntry('ANA QUISPE', { stage });
  const encounters = [
    ...(hasTriage ? [getRecord(mockConfig.triageEncounter.encounterTypeUuid)] : []),
    ...(hasAttention ? [getRecord(mockConfig.attentionEncounter.encounterTypeUuid)] : []),
  ];
  return { ...patient, visit: { ...patient.visit, encounters } };
}

function renderCell(queueEntry: EmergencyQueueEntry) {
  render(<EmergencyQueueActionsCell queueEntry={queueEntry} />);
  return userEvent.setup();
}

async function openMenu(queueEntry: EmergencyQueueEntry) {
  const user = renderCell(queueEntry);
  await user.click(screen.getByRole('button', { name: 'Más acciones para ANA QUISPE' }));
  return user;
}

function expectTriageForm({ patient }: EmergencyQueueEntry) {
  expect(launchWorkspace2).toHaveBeenCalledWith(
    WORKSPACES.TRIAGE_VITALS_FORM,
    expect.objectContaining({
      encounterTypeUuid: mockConfig.triageEncounter.encounterTypeUuid,
      expectedVisitTypeUuid: mockConfig.emergencyVisitTypeUuid,
      locationUuid: mockConfig.emergencyLocationUuid,
      onVitalsSaved: expect.any(Function),
      profile: 'emergency-triage',
    }),
    null,
    { patientUuid: patient.uuid },
  );
}

beforeEach(() => {
  vi.mocked(useConfig<Config>).mockReturnValue(mockConfig);
  vi.mocked(userHasAccess).mockReturnValue(true);
  mockUpdateEmergencyQueueEntry.mockReset();
});

describe('the next step', () => {
  it.each([
    ['somebody who waits for triage', getPatient('waitingTriage'), 'Iniciar triaje', MODALS.SERVE_PATIENT],
    [
      'somebody with vital signs',
      getPatient('inTriage', { hasTriage: true }),
      'Asignar prioridad',
      MODALS.ASSIGN_PRIORITY,
    ],
    ['somebody who waits for the attention', getPatient('waitingAttention'), 'Atender', MODALS.SERVE_PATIENT],
  ])('of %s', async (_patient, queueEntry, name, modal) => {
    const user = renderCell(queueEntry);
    await user.click(screen.getByRole('button', { name }));

    expect(mockShowModal).toHaveBeenCalledWith(modal, expect.objectContaining({ queueEntry }));
    expect(launchWorkspace2).not.toHaveBeenCalled();
  });

  it('in triage is recording the vital signs', async () => {
    const queueEntry = getPatient('inTriage');
    const user = renderCell(queueEntry);
    await user.click(screen.getByRole('button', { name: 'Registrar triaje' }));
    expectTriageForm(queueEntry);
  });

  it.each([
    ['is recording it', 'Registrar atención', false],
    ['is recording the evolution or the exit, once somebody has recorded it', 'Evolución o salida', true],
  ])('in the attention %s', async (_step, name, hasAttention) => {
    const queueEntry = getPatient('inAttention', { hasAttention });
    const user = renderCell(queueEntry);
    await user.click(screen.getByRole('button', { name }));
    expect(launchWorkspace2).toHaveBeenCalledWith(WORKSPACES.ATTENTION_FORM, { queueEntry });
  });
});

describe('the menu', () => {
  it('has a short tooltip, so that it does not cover the next step', () => {
    renderCell(getPatient('waitingTriage'));
    expect(screen.getByRole('tooltip', { hidden: true })).toHaveTextContent(/^Más acciones$/);
  });

  it('lets assign the priority before the vital signs, for whoever cannot wait', async () => {
    const queueEntry = getPatient('waitingTriage');
    const user = await openMenu(queueEntry);
    await user.click(screen.getByText('Asignar prioridad'));
    expect(mockShowModal).toHaveBeenCalledWith(MODALS.ASSIGN_PRIORITY, expect.objectContaining({ queueEntry }));
  });

  it('lets measure the vital signs again before assigning the priority', async () => {
    const queueEntry = getPatient('inTriage', { hasTriage: true });
    const user = await openMenu(queueEntry);
    await user.click(screen.getByText('Registrar signos vitales'));
    expectTriageForm(queueEntry);
  });

  it('lets complete the triage of whoever went straight to the attention', async () => {
    const queueEntry = getPatient('waitingAttention');
    const user = await openMenu(queueEntry);
    await user.click(screen.getByText('Completar triaje'));
    expectTriageForm(queueEntry);
  });

  it('offers to change the priority, and not to repeat triage, after it', async () => {
    await openMenu(getPatient('inAttention', { hasTriage: true }));
    expect(screen.getByText('Cambiar prioridad')).toBeInTheDocument();
    expect(screen.queryByText('Completar triaje')).not.toBeInTheDocument();
  });

  it('asks before removing the patient from the queue', async () => {
    const queueEntry = getPatient('waitingTriage');
    const user = await openMenu(queueEntry);
    await user.click(screen.getByText('Retirar de la cola'));
    expect(mockShowModal).toHaveBeenCalledWith(
      MODALS.REMOVE_QUEUE_ENTRIES,
      expect.objectContaining({ queueEntries: [queueEntry] }),
    );
  });

  it('prints the label of the patient in the shared dialog', async () => {
    const queueEntry = getPatient('waitingTriage');
    const user = await openMenu(queueEntry);
    await user.click(screen.getByText('Imprimir etiqueta'));
    expect(mockShowModal).toHaveBeenCalledWith(
      MODALS.PRINT_PATIENT_IDENTITY,
      expect.objectContaining({ context: 'emergency', patientUuid: queueEntry.patient.uuid }),
    );
  });

  it('does not offer the label to whom the server would refuse it', async () => {
    vi.mocked(userHasAccess).mockImplementation(
      (required) => !(Array.isArray(required) ? required : [required]).includes(patientIdentityPrintPrivilege),
    );
    await openMenu(getPatient('waitingTriage'));
    expect(screen.queryByText('Imprimir etiqueta')).not.toBeInTheDocument();
    expect(screen.getByText('Retirar de la cola')).toBeInTheDocument();
  });

  it('returns the patient to waiting', async () => {
    mockUpdateEmergencyQueueEntry.mockResolvedValue(undefined);
    const queueEntry = getPatient('inAttention');
    const user = await openMenu(queueEntry);
    await user.click(screen.getByText('Devolver a espera'));

    expect(mockUpdateEmergencyQueueEntry).toHaveBeenCalledWith(queueEntry.uuid, {
      statusUuid: mockConfig.queueStatuses.waitingUuid,
    });
    await waitFor(() => expect(showSnackbar).toHaveBeenCalledWith(expect.objectContaining({ kind: 'success' })));
    expect(refresh).toHaveBeenCalledOnce();
  });

  it('says that the patient was not returned to waiting', async () => {
    mockUpdateEmergencyQueueEntry.mockRejectedValue(new Error('synthetic failure'));
    const user = await openMenu(getPatient('inTriage'));
    await user.click(screen.getByText('Devolver a espera'));

    await waitFor(() =>
      expect(showSnackbar).toHaveBeenCalledWith(
        expect.objectContaining({ kind: 'error', title: 'No se cambió el estado' }),
      ),
    );
    expect(refresh).toHaveBeenCalledOnce();
  });

  it('does not return to waiting whoever is already waiting', async () => {
    await openMenu(getPatient('waitingAttention'));
    expect(screen.queryByText('Devolver a espera')).not.toBeInTheDocument();
  });
});

it('only lets consult without the privilege to change the queue', async () => {
  vi.mocked(userHasAccess).mockReturnValue(false);
  await openMenu(getPatient('inAttention'));

  expect(screen.queryByRole('button', { name: 'Registrar atención' })).not.toBeInTheDocument();
  expect(screen.getByText('Ver historia clínica')).toBeInTheDocument();
  for (const action of ['Cambiar prioridad', 'Completar triaje', 'Devolver a espera', 'Retirar de la cola']) {
    expect(screen.queryByText(action)).not.toBeInTheDocument();
  }
});
