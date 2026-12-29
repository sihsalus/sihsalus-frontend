import { launchWorkspace2, showModal, showSnackbar } from '@openmrs/esm-framework';
import { type RemovalModalProps } from '@openmrs/esm-patient-common-lib';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { renderWithSwr } from 'test-utils';
import { getPanelProps, readRows, startBillingServer } from '../../../test-utils/billing-server';
import PaymentMethodForm, { type PaymentMethodFormProps } from './payment-method-form.workspace';
import PaymentMethods from './payment-methods.component';

const renderForm = (workspaceProps: PaymentMethodFormProps) => {
  const props = { ...getPanelProps(), workspaceProps };
  renderWithSwr(<PaymentMethodForm {...props} />);
  return props;
};

const findField = (name: string) => screen.findByRole('textbox', { name });
const save = (user: UserEvent) => user.click(screen.getByRole('button', { name: 'Save' }));

describe('PaymentMethods', () => {
  it('shows how many services have a price with each one, and opens it to be changed', async () => {
    const user = userEvent.setup();
    startBillingServer();
    renderWithSwr(<PaymentMethods />);

    await waitFor(() =>
      expect(readRows()).toEqual([
        ['Card', '2'],
        ['CashNotes and coins', '3'],
      ]),
    );
    await user.click(screen.getByRole('button', { name: 'Card' }));
    expect(launchWorkspace2).toHaveBeenLastCalledWith('payment-method-form', { methodUuid: 'card' });
    await user.click(screen.getByRole('button', { name: 'Add payment method' }));
    expect(launchWorkspace2).toHaveBeenLastCalledWith('payment-method-form', {});
  });
});

describe('PaymentMethodForm', () => {
  it('adds a payment method with a name that no other one has', async () => {
    const user = userEvent.setup();
    const { desk, sent } = startBillingServer();
    const { closeWorkspace } = renderForm({});

    const name = await findField('Name');
    await user.type(name, 'cash');
    await save(user);
    expect(await screen.findByText('This name is already in use')).toBeInTheDocument();
    expect(sent).toEqual([]);

    await user.clear(name);
    await user.type(name, 'Transfer');
    await save(user);
    await waitFor(() => expect(closeWorkspace).toHaveBeenCalledWith({ discardUnsavedChanges: true }));
    expect(desk.methods.at(-1)).toEqual({ uuid: 'new-1', description: '', name: 'Transfer' });
    expect(showSnackbar).toHaveBeenCalledWith({
      kind: 'success',
      subtitle: 'Transfer',
      title: 'Payment method saved',
    });
  });

  it('changes a payment method and can empty its description', async () => {
    const user = userEvent.setup();
    const { desk } = startBillingServer();
    const { closeWorkspace } = renderForm({ methodUuid: 'cash' });

    await user.clear(await findField('Description (optional)'));
    await save(user);
    await waitFor(() => expect(closeWorkspace).toHaveBeenCalled());
    expect(desk.methods[0]).toEqual({ uuid: 'cash', description: '', name: 'Cash' });
  });

  it('says how many services lose a price before it is removed', async () => {
    const user = userEvent.setup();
    const { desk } = startBillingServer();
    const { closeWorkspace } = renderForm({ methodUuid: 'card' });

    await user.click(await screen.findByRole('button', { name: 'Remove payment method' }));
    const { asksReason, explanation, onRemove, title } = vi.mocked(showModal).mock
      .lastCall[1] as unknown as RemovalModalProps;
    expect(title).toBe('Remove Card?');
    expect(explanation).toContain('2 services have a price with it.');
    expect(asksReason).toBeFalsy();
    await act(async () => {
      await onRemove('');
    });
    expect(desk.methods.map(({ uuid }) => uuid)).toEqual(['cash']);
    expect(closeWorkspace).toHaveBeenCalled();
  });

  it('is not removed when it is the only one', async () => {
    startBillingServer({ methods: [{ uuid: 'cash', name: 'Cash' }] });
    renderForm({ methodUuid: 'cash' });

    expect(await screen.findByText(/cannot be removed because it is the only one/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remove payment method' })).not.toBeInTheDocument();
  });
});
