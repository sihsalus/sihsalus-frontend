import { type FetchResponse, openmrsFetch, showSnackbar } from '@openmrs/esm-framework';
import type { Order } from '@openmrs/esm-patient-common-lib';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import { renderWithSwr } from 'test-utils';

import OrderCancellationForm from './cancel-order-form.component';

const closeWorkspace = vi.fn();
const user = userEvent.setup();

const renderForm = () => {
  const props = {
    closeWorkspace,
    groupProps: { patientUuid: 'patient-uuid' },
    workspaceProps: { order: { uuid: 'order-uuid', display: 'Serum chloride', orderNumber: 'ORD-197' } as Order },
  } as unknown as ComponentProps<typeof OrderCancellationForm>;
  return renderWithSwr(<OrderCancellationForm {...props} />);
};

const getReason = () => screen.getByRole('textbox', { name: 'Reason for cancellation' });
const submit = () => user.click(screen.getByRole('button', { name: 'Cancel order' }));

beforeEach(() => {
  vi.mocked(openmrsFetch)
    .mockReset()
    .mockResolvedValue({ ok: true } as FetchResponse);
});

it('asks only for what it saves, and needs a reason', async () => {
  renderForm();
  expect(screen.getByRole('heading', { name: 'Serum chloride' })).toBeInTheDocument();
  expect(screen.getAllByRole('textbox')).toEqual([getReason()]);

  await user.type(getReason(), '   ');
  await submit();

  expect(await screen.findByText('Reason for cancellation is required')).toBeInTheDocument();
  expect(openmrsFetch).not.toHaveBeenCalled();
});

it('tells the service that the order was cancelled, and why', async () => {
  renderForm();

  await user.type(getReason(), '  The patient travelled ');
  await submit();

  await waitFor(() => expect(closeWorkspace).toHaveBeenCalledExactlyOnceWith({ discardUnsavedChanges: true }));
  expect(openmrsFetch).toHaveBeenCalledExactlyOnceWith(
    '/ws/rest/v1/order/order-uuid/fulfillerdetails/',
    expect.objectContaining({
      body: { fulfillerComment: 'The patient travelled', fulfillerStatus: 'DECLINED' },
      method: 'POST',
    }),
  );
  expect(showSnackbar).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ kind: 'success', subtitle: 'Order ORD-197 has been cancelled successfully' }),
  );
});

it('fills the reason with a common one', async () => {
  renderForm();

  await user.click(screen.getByRole('button', { name: 'There is no reagent' }));

  expect(getReason()).toHaveValue('There is no reagent');
});

it('sends the cancellation once', async () => {
  vi.mocked(openmrsFetch).mockReturnValue(new Promise(() => {}));
  renderForm();
  await user.type(getReason(), 'Duplicate');
  await submit();

  const saving = await screen.findByRole('button', { name: /Saving/ });
  expect(saving).toBeDisabled();
  await user.click(saving);

  expect(openmrsFetch).toHaveBeenCalledOnce();
});

it('keeps the reason when the order could not be cancelled', async () => {
  vi.mocked(openmrsFetch).mockRejectedValue(new Error('private detail'));
  renderForm();
  await user.type(getReason(), 'Duplicate');

  await submit();

  await waitFor(() =>
    expect(showSnackbar).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ kind: 'error', title: 'Error cancelling order' }),
    ),
  );
  expect(closeWorkspace).not.toHaveBeenCalled();
  expect(getReason()).toHaveValue('Duplicate');
  expect(await screen.findByRole('button', { name: 'Cancel order' })).toBeEnabled();
});
