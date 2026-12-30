import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Snackbar } from './snackbar.component';

const mockCloseSnackbar = vi.fn();

describe('Snackbar component', () => {
  beforeAll(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
  afterEach(() => {
    act(() => {
      vi.runAllTimers();
    });
  });
  afterAll(vi.useRealTimers);

  it('renders a snackbar notification', () => {
    renderSnackbar();

    const snackbar = screen.getByRole('status', { name: /order submitted/i });
    const closeButton = screen.getByRole('button', { name: /close snackbar/i });
    expect(snackbar).toBeInTheDocument();
    expect(snackbar.classList).toContainEqual(expect.stringMatching('success'));
    expect(closeButton).toBeInTheDocument();
  });

  it('renders an error notification if kind is set to error', () => {
    renderSnackbar({
      snackbar: {
        kind: 'error',
        title: 'Error submitting order',
        subtitle: 'Error contacting lab system. Please try again later',
      },
    });

    const snackbar = screen.getByRole('alert', { name: /error submitting order/i });
    expect(snackbar).toBeInTheDocument();
    expect(snackbar.classList).toContainEqual(expect.stringMatching('error'));
    expect(screen.getByRole('button', { name: /close snackbar/i })).toBeInTheDocument();
    expect(screen.getByText(/error contacting lab system. please try again later/i)).toBeInTheDocument();
  });

  it('automatically dismisses error notifications after eight seconds by default', async () => {
    renderSnackbar({
      snackbar: {
        kind: 'error',
        title: 'Error submitting order',
      },
    });

    act(() => {
      vi.advanceTimersByTime(8250);
    });

    await waitFor(() => expect(mockCloseSnackbar).toHaveBeenCalledTimes(1), { timeout: 200 });
  });

  it('does not restart the dismissal timer when the parent rerenders', async () => {
    const { rerender } = renderSnackbar({
      snackbar: {
        kind: 'error',
        title: 'Error submitting order',
      },
      closeSnackbar: vi.fn(),
    });

    act(() => {
      vi.advanceTimersByTime(7000);
    });

    const latestCloseSnackbar = vi.fn();
    rerender(
      <Snackbar
        snackbar={{ id: 1, kind: 'error', title: 'Error submitting order' }}
        closeSnackbar={latestCloseSnackbar}
      />,
    );

    act(() => {
      vi.advanceTimersByTime(1250);
    });

    await waitFor(() => expect(latestCloseSnackbar).toHaveBeenCalledTimes(1), { timeout: 200 });
  });

  it('keeps explicitly persistent notifications visible', () => {
    renderSnackbar({
      snackbar: {
        autoClose: false,
        kind: 'error',
        title: 'Blocking error',
      },
    });

    act(() => {
      vi.advanceTimersByTime(30000);
    });

    expect(mockCloseSnackbar).not.toHaveBeenCalled();
  });

  it('automatically dismisses the snackbar after a timeout if autoClose is set to true', {
    timeout: 2000,
  }, async () => {
    renderSnackbar({
      snackbar: {
        autoClose: true,
        timeoutInMs: 500,
        title: 'Order submitted',
      },
    });

    const snackbar = screen.getByRole('status', { name: /order submitted/i });
    expect(snackbar).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(750);
    });

    await waitFor(() => expect(mockCloseSnackbar).toHaveBeenCalledTimes(1), { timeout: 200 });
  });

  it('renders an actionable variant of the snackbar if actionButtonLabel is provided', () => {
    renderSnackbar({
      snackbar: {
        actionButtonLabel: 'Undo',
        title: 'Order submitted',
      },
    });

    const snackbar = screen.getByRole('status', { name: /order submitted/i });
    const actionButton = screen.getByRole('button', { name: /undo/i });
    expect(snackbar).toBeInTheDocument();
    expect(actionButton).toBeInTheDocument();
  });

  it('leaves the person in the field where they are typing', () => {
    render(
      <>
        <input aria-label="First field" />
        <input aria-label="Second field" />
      </>,
    );
    screen.getByLabelText('First field').focus();

    renderSnackbar({ snackbar: { id: 1, actionButtonLabel: 'Print', autoClose: false, title: 'Results saved' } });
    expect(screen.getByLabelText('First field')).toHaveFocus();

    // After using the notice, another field can be used at once.
    act(() => screen.getByRole('button', { name: 'Print' }).focus());
    act(() => screen.getByLabelText('Second field').focus());
    expect(screen.getByLabelText('Second field')).toHaveFocus();
    expect(screen.queryByText('Focus sentinel')).not.toBeInTheDocument();
  });

  it('gives more time to a notice with a button and waits while the person is on it', async () => {
    renderSnackbar({ snackbar: { id: 1, actionButtonLabel: 'Undo', title: 'Visit deleted' } });

    act(() => {
      vi.advanceTimersByTime(7000);
    });
    fireEvent.mouseEnter(screen.getByRole('status'));
    act(() => {
      vi.advanceTimersByTime(20000);
    });
    expect(mockCloseSnackbar).not.toHaveBeenCalled();

    fireEvent.mouseLeave(screen.getByRole('status'));
    act(() => {
      vi.advanceTimersByTime(8250);
    });
    await waitFor(() => expect(mockCloseSnackbar).toHaveBeenCalledTimes(1), { timeout: 200 });
  });

  it('does not close while the keyboard is on it', () => {
    renderSnackbar({ snackbar: { id: 1, actionButtonLabel: 'Undo', title: 'Visit deleted' } });

    act(() => screen.getByRole('button', { name: 'Undo' }).focus());
    act(() => {
      vi.advanceTimersByTime(30000);
    });

    expect(mockCloseSnackbar).not.toHaveBeenCalled();
  });

  it('truncates a long subtitle and shows its full content in a modal', async () => {
    const longSubtitle = 'A long laboratory order description '.repeat(10);
    renderSnackbar({ snackbar: { autoClose: false, title: 'Orders placed', subtitle: longSubtitle } });

    expect(screen.queryByText(longSubtitle)).not.toBeInTheDocument();
    screen.getByRole('button', { name: /show more/i }).click();

    const dialog = await screen.findByRole('dialog', { name: /orders placed/i });
    expect(dialog).toBeInTheDocument();
    // El subtitulo no lleva comas, asi que el modal lo pinta como un unico
    // parrafo. Se ancla al parrafo para no coincidir tambien con sus ancestros.
    expect(
      within(dialog).getByText(
        (_, element) => element?.tagName === 'P' && element.textContent?.trim() === longSubtitle.trim(),
      ),
    ).toBeInTheDocument();
  });
});

function renderSnackbar(overrides = {}) {
  const testProps = {
    snackbar: {
      id: 1,
      title: 'Order submitted',
    },
    closeSnackbar: mockCloseSnackbar,
  };

  return render(<Snackbar {...testProps} {...overrides} />);
}
