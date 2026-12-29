import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import RemovalModal from './removal.modal';

const renderModal = (onRemove: () => Promise<unknown>) => {
  const close = vi.fn();
  render(
    <RemovalModal
      close={close}
      explanation="It can no longer be chosen for a bed."
      onRemove={onRemove}
      refusalReason="Another bed uses it."
      title="Remove the type Crib?"
    />,
  );
  return close;
};

describe('RemovalModal', () => {
  it('removes only after a confirmation', async () => {
    const user = userEvent.setup();
    const onRemove = vi.fn().mockResolvedValue(null);
    const close = renderModal(onRemove);

    expect(screen.getByRole('heading', { name: 'Remove the type Crib?' })).toBeInTheDocument();
    expect(onRemove).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(close).toHaveBeenCalled());
    expect(onRemove).toHaveBeenCalledTimes(1);
  });

  it('stays open with the reason when the server refuses it', async () => {
    const user = userEvent.setup();
    const close = renderModal(vi.fn().mockRejectedValue(new Error('[could not execute statement]')));

    await user.click(screen.getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('Another bed uses it.')).toBeInTheDocument();
    expect(screen.queryByText(/could not execute statement/)).not.toBeInTheDocument();
    expect(close).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Delete' })).toBeEnabled();
  });
});
