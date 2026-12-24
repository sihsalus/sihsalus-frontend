import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CloseOtherVisitModal from './close-other-visit.modal';

function renderModal() {
  const closeModal = vi.fn();
  const onConfirm = vi.fn();
  render(
    <CloseOtherVisitModal
      closeModal={closeModal}
      onConfirm={onConfirm}
      visit={{
        uuid: 'visit',
        visitType: { uuid: 'outpatient', display: 'Atención Ambulatoria' },
        location: { uuid: 'location', display: 'UPSS - CONSULTA EXTERNA' },
        startDatetime: '2026-08-10T14:00:00.000Z',
      }}
    />,
  );
  return { closeModal, onConfirm, user: userEvent.setup() };
}

describe('CloseOtherVisitModal', () => {
  it('says which visit is open and since when', () => {
    renderModal();
    expect(screen.getByText('Atención Ambulatoria · UPSS - CONSULTA EXTERNA')).toBeInTheDocument();
    expect(screen.getByText(/^Abierta desde/)).toHaveTextContent('2026');
  });

  it('closes the visit only when it is confirmed', async () => {
    const { closeModal, onConfirm, user } = renderModal();

    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(closeModal).toHaveBeenCalledOnce();
    expect(onConfirm).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Cerrar visita y continuar' }));
    expect(onConfirm).toHaveBeenCalledOnce();
  });
});
