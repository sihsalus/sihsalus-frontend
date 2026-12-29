import { openmrsFetch, showSnackbar, useLayoutType, Workspace2 } from '@openmrs/esm-framework';
import { screen, waitFor } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { renderWithSwr } from 'test-utils';
import { getPanelProps, startBillingServer } from '../../../test-utils/billing-server';
import BillableServices from '../billable-services.component';
import BillableServiceForm, { type BillableServiceFormProps } from './billable-service-form.workspace';

const renderForm = (workspaceProps: BillableServiceFormProps) => {
  const props = { ...getPanelProps(), workspaceProps };
  renderWithSwr(<BillableServiceForm {...props} />);
  return props;
};

const findField = (name: string) => screen.findByRole('textbox', { name });
const getField = (name: string) => screen.getByRole('textbox', { name });
const save = (user: UserEvent) => user.click(screen.getByRole('button', { name: 'Save' }));

const chooseExam = async (user: UserEvent, typed: string, name: string) => {
  await user.type(await screen.findByRole('combobox', { name: 'Laboratory exam (optional)' }), typed);
  await user.click(await screen.findByText(name));
};

describe('BillableServiceForm', () => {
  beforeEach(() => {
    vi.mocked(useLayoutType).mockReturnValue('small-desktop');
  });

  it('adds a service with the same price for every payment method', async () => {
    const user = userEvent.setup();
    const { desk, sent } = startBillingServer();
    const { closeWorkspace } = renderForm({});

    await user.type(await findField('Name'), ' Dental consultation ');
    expect(screen.queryByRole('button', { name: 'Same price for the rest' })).not.toBeInTheDocument();
    await user.type(getField('Cash'), '12,5');
    await user.click(await screen.findByRole('button', { name: 'Same price for the rest' }));
    expect(getField('Card')).toHaveValue('12,5');
    expect(getField('Card')).toHaveFocus();
    expect(screen.queryByRole('button', { name: 'Same price for the rest' })).not.toBeInTheDocument();
    await save(user);

    await waitFor(() => expect(closeWorkspace).toHaveBeenCalledWith({ discardUnsavedChanges: true }));
    expect(sent).toEqual([
      {
        body: {
          concept: null,
          name: 'Dental consultation',
          servicePrices: [
            { name: 'Card', paymentMode: 'card', price: 12.5 },
            { name: 'Cash', paymentMode: 'cash', price: 12.5 },
          ],
          serviceStatus: 'ENABLED',
          shortName: '',
        },
        request: 'POST billing/api/billable-service',
      },
    ]);
    expect(desk.services.at(-1)).toMatchObject({ name: 'Dental consultation', status: 'ENABLED' });
    expect(showSnackbar).toHaveBeenCalledWith({
      kind: 'success',
      subtitle: 'Dental consultation',
      title: 'Service saved',
    });
  });

  it('keeps the prices that did not change, and only removes the ones left blank', async () => {
    const user = userEvent.setup();
    const { desk } = startBillingServer();
    const { closeWorkspace } = renderForm({ serviceUuid: 'consultation' });

    expect(await findField('Name')).toHaveValue('Consultation');
    expect(getField('Short name (optional)')).toHaveValue('General');
    expect(getField('Cash')).toHaveValue('10.00');
    await user.clear(getField('Card'));
    await user.clear(getField('Cash'));
    await user.type(getField('Cash'), '11.20');
    await save(user);

    await waitFor(() => expect(closeWorkspace).toHaveBeenCalled());
    expect(desk.services[1]).toMatchObject({
      prices: [{ uuid: 'price-cash', method: 'cash', name: 'Cash', price: 11.2 }],
      shortName: 'General',
      status: 'ENABLED',
      // The configuration does not say which types there are, so the form leaves the one of the service as it is.
      type: 'visit',
    });
  });

  it('disables a service', async () => {
    const user = userEvent.setup();
    const { desk } = startBillingServer();
    const { closeWorkspace } = renderForm({ serviceUuid: 'consultation' });

    await user.click(await screen.findByRole('checkbox', { name: 'Enabled' }));
    await save(user);
    await waitFor(() => expect(closeWorkspace).toHaveBeenCalled());
    expect(desk.services[1]).toMatchObject({ status: 'DISABLED' });
  });

  it('does not enable a disabled service because something else changes', async () => {
    const user = userEvent.setup();
    const { desk } = startBillingServer();
    const { closeWorkspace } = renderForm({ serviceUuid: 'surgery' });

    expect(await screen.findByRole('checkbox', { name: 'Enabled' })).not.toBeChecked();
    await user.type(getField('Short name (optional)'), 'Theatre');
    await save(user);
    await waitFor(() => expect(closeWorkspace).toHaveBeenCalled());
    expect(desk.services[3]).toMatchObject({ shortName: 'Theatre', status: 'DISABLED' });
  });

  it('asks for a name that no other service has, and for amounts that make sense', async () => {
    const user = userEvent.setup();
    const { sent } = startBillingServer();
    const { closeWorkspace } = renderForm({ serviceUuid: 'ultrasound' });

    const name = await findField('Name');
    await user.clear(name);
    await user.type(getField('Cash'), '0');
    await user.type(getField('Card'), '1,234.50');
    await save(user);
    expect(await screen.findByText('Required')).toBeInTheDocument();
    expect(screen.getAllByText('Enter an amount above zero, such as 12.50')).toHaveLength(2);

    await user.type(name, 'CONSULTATION');
    expect(await screen.findByText('This name is already in use')).toBeInTheDocument();
    expect(sent).toEqual([]);
    expect(closeWorkspace).not.toHaveBeenCalled();
  });

  it('keeps what was typed when the server refuses it', async () => {
    const user = userEvent.setup();
    const { refused, sent } = startBillingServer();
    const { closeWorkspace } = renderForm({ serviceUuid: 'ultrasound' });

    await user.type(await findField('Cash'), '45');
    refused.add('billing/billableService');
    await save(user);

    const title = await screen.findByText('The service could not be saved');
    expect(title.closest('[role="alert"]')).toHaveTextContent('Try again in a moment.');
    expect(getField('Cash')).toHaveValue('45');
    expect(sent).toHaveLength(1);
    expect(closeWorkspace).not.toHaveBeenCalled();
    expect(vi.mocked(Workspace2).mock.lastCall[0]).toMatchObject({ hasUnsavedChanges: true, title: 'Edit service' });
  });

  it('keeps what was typed when the list beside it cannot be read again', async () => {
    const user = userEvent.setup();
    startBillingServer();
    const props = { ...getPanelProps(), workspaceProps: { serviceUuid: 'ultrasound' } };
    renderWithSwr(
      <>
        <BillableServices />
        <BillableServiceForm {...props} />
      </>,
    );

    await user.type(await findField('Cash'), '45');
    vi.mocked(openmrsFetch).mockRejectedValue(new Error('Synthetic failure'));
    await user.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(await screen.findByText('Error State')).toBeInTheDocument();
    expect(getField('Cash')).toHaveValue('45');
  });

  it('is charged with an exam that no other service charges', async () => {
    const user = userEvent.setup();
    const { desk, sent } = startBillingServer();
    const { closeWorkspace } = renderForm({ serviceUuid: 'ultrasound' });

    await chooseExam(user, 'count', 'Blood count');
    await save(user);
    expect(await screen.findByText('It is already charged with the service Laboratory A.')).toBeInTheDocument();
    expect(sent).toEqual([]);

    await user.click(screen.getByRole('button', { name: 'Clear the selection' }));
    await chooseExam(user, 'glucose', 'Blood glucose');
    await save(user);
    await waitFor(() => expect(closeWorkspace).toHaveBeenCalled());
    expect(desk.services[0]).toMatchObject({ exam: 'glucose' });
  });

  it('says that no exam has what was typed', async () => {
    const user = userEvent.setup();
    startBillingServer();
    renderForm({});

    await user.type(await screen.findByRole('combobox', { name: 'Laboratory exam (optional)' }), 'nothing');
    expect(await screen.findByText('No exam has that name.')).toBeInTheDocument();
  });

  it('still shows the price of a payment method that was removed', async () => {
    const user = userEvent.setup();
    const { desk } = startBillingServer({ methods: [{ uuid: 'card', name: 'Card' }] });
    const { closeWorkspace } = renderForm({ serviceUuid: 'consultation' });

    expect(await findField('Removed')).toHaveValue('10.00');
    expect(screen.getByText('This payment method was removed.')).toBeInTheDocument();
    await user.clear(getField('Removed'));
    await save(user);
    await waitFor(() => expect(closeWorkspace).toHaveBeenCalled());
    expect(desk.services[1].prices).toEqual([{ uuid: 'price-card', method: 'card', name: 'Card', price: 12.5 }]);
  });

  it('says that there is no way to pay yet', async () => {
    startBillingServer({ methods: [] });
    renderForm({});

    expect(await screen.findByText('No payment methods have been added yet.')).toBeInTheDocument();
  });

  it('offers the types of service only when the configuration says which they are', async () => {
    const user = userEvent.setup();
    const { desk } = startBillingServer({}, { serviceTypes: { billableService: 'types' } });
    const { closeWorkspace } = renderForm({ serviceUuid: 'consultation' });

    const type = await screen.findByRole('combobox', { name: 'Type (optional)' });
    expect(type).toHaveValue('visit');
    await user.selectOptions(type, 'Tests');
    await save(user);
    await waitFor(() => expect(closeWorkspace).toHaveBeenCalled());
    expect(desk.services[1]).toMatchObject({ type: 'test' });
  });

  it('says that the service is no longer there', async () => {
    startBillingServer();
    renderForm({ serviceUuid: 'removed' });

    expect(await screen.findByText('This is no longer here')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
  });
});
