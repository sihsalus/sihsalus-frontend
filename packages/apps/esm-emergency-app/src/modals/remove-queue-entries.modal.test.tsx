import { showSnackbar } from '@openmrs/esm-framework';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mockQueueEntry } from '../../test-utils/queue-entry';
import { type EmergencyQueueEntry, endEmergencyQueueEntry } from '../resources/emergency.resource';
import RemoveQueueEntriesModal from './remove-queue-entries.modal';

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));

vi.mock('../resources/emergency.resource', async () => ({
  ...(await vi.importActual('../resources/emergency.resource')),
  endEmergencyQueueEntry: vi.fn(),
  useMutateEmergencyQueueEntries: () => ({ mutateEmergencyQueueEntries: refresh }),
}));

const mockEndQueueEntry = vi.mocked(endEmergencyQueueEntry);
const [ana, luis, rosa] = ['ANA QUISPE', 'LUIS CANAYO', 'ROSA HUAMANI'].map((name) => mockQueueEntry(name));

function renderModal(...queueEntries: Array<EmergencyQueueEntry>) {
  const closeModal = vi.fn();
  render(<RemoveQueueEntriesModal closeModal={closeModal} queueEntries={queueEntries} />);
  return { closeModal, user: userEvent.setup() };
}

const confirm = { name: 'Retirar' };

beforeEach(() => {
  mockEndQueueEntry.mockReset().mockResolvedValue(undefined);
});

describe('RemoveQueueEntriesModal', () => {
  it('says who is going to be removed, and does it once', async () => {
    const { closeModal, user } = renderModal(ana);
    expect(screen.getByText('ANA QUISPE')).toBeInTheDocument();
    expect(mockEndQueueEntry).not.toHaveBeenCalled();

    await user.dblClick(screen.getByRole('button', confirm));

    await waitFor(() => expect(closeModal).toHaveBeenCalledOnce());
    expect(mockEndQueueEntry).toHaveBeenCalledExactlyOnceWith(ana.uuid);
    expect(refresh).toHaveBeenCalledOnce();
    expect(showSnackbar).toHaveBeenCalledWith(expect.objectContaining({ kind: 'success' }));
  });

  it('removes several patients', async () => {
    const { closeModal, user } = renderModal(ana, luis, rosa);
    expect(screen.getByText('3 pacientes')).toBeInTheDocument();

    await user.click(screen.getByRole('button', confirm));

    await waitFor(() => expect(closeModal).toHaveBeenCalledOnce());
    expect(mockEndQueueEntry.mock.calls).toEqual([[ana.uuid], [luis.uuid], [rosa.uuid]]);
    expect(showSnackbar).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'success', title: '3 pacientes retirados de la cola' }),
    );
  });

  it.each([
    ['only some of them', 1, 'warning'],
    ['nobody', 3, 'error'],
  ])('says it when it removes %s, and updates the list', async (_result, failures, kind) => {
    for (let index = 0; index < failures; index++)
      mockEndQueueEntry.mockRejectedValueOnce(new Error('synthetic failure'));
    const { closeModal, user } = renderModal(ana, luis, rosa);

    await user.click(screen.getByRole('button', confirm));

    await waitFor(() => expect(closeModal).toHaveBeenCalledOnce());
    expect(refresh).toHaveBeenCalledOnce();
    expect(showSnackbar).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        kind,
        subtitle: 'Revise la lista e intente nuevamente.',
        title: `No se retiró a ${failures} pacientes`,
      }),
    );
  });

  it('removes nobody when it is cancelled', async () => {
    const { closeModal, user } = renderModal(ana);
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(closeModal).toHaveBeenCalledOnce();
    expect(mockEndQueueEntry).not.toHaveBeenCalled();
  });
});
