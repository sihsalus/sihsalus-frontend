import { navigate, showSnackbar, useVisit, Workspace2 } from '@openmrs/esm-framework';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { renderWithSwr } from 'test-utils';
import { getPanelProps, signIn, startBillingServer } from '../../test-utils/billing-server';
import { syntheticBills } from '../../test-utils/bills';
import BillingForm, { type BillingFormProps } from './billing-form.workspace';

const unpaid = syntheticBills[1];

const renderForm = (workspaceProps: BillingFormProps) => {
  const props = { ...getPanelProps(), workspaceProps };
  renderWithSwr(<BillingForm {...props} />);
  return props;
};

const findPicker = () => screen.findByRole('combobox', { name: 'Add a service' });

/** Looks for a service that is the only one with that text, and chooses it. */
const addService = async (user: UserEvent, typed: string) => {
  await user.type(await findPicker(), typed);
  await user.click(within(screen.getByRole('listbox', { hidden: true })).getByRole('option', { hidden: true }));
};

const getQuantities = () => screen.getAllByRole('textbox', { name: 'Quantity' });
const readQuantities = () => getQuantities().map((field) => (field as HTMLInputElement).value);

const writeQuantity = async (user: UserEvent, index: number, quantity: string) => {
  await user.clear(getQuantities()[index]);
  await user.type(getQuantities()[index], quantity);
};

const save = (user: UserEvent, name = 'Create bill') => user.click(screen.getByRole('button', { name }));

describe('BillingForm', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.mocked(useVisit).mockReturnValue({ activeVisit: null } as ReturnType<typeof useVisit>);
  });

  it('makes a bill with what each service costs, and opens it to be charged', async () => {
    const user = userEvent.setup();
    const { sent } = startBillingServer();
    const { closeWorkspace } = renderForm({ opensBill: true, patientUuid: 'juan' });

    await addService(user, 'consult');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Price' }), 'price-card');
    await writeQuantity(user, 0, '2');
    await addService(user, 'labor');
    // It costs the same with every payment method, so there is nothing to choose.
    expect(screen.getByText('PEN 18.00 each')).toBeInTheDocument();
    expect(screen.getByText('Total')).toHaveTextContent('PEN 43.00');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Cash point' }), 'Night cash point');
    await save(user);

    await waitFor(() =>
      expect(closeWorkspace).toHaveBeenCalledWith({ closeWindow: true, discardUnsavedChanges: true }),
    );
    expect(sent).toEqual([
      {
        body: {
          cashPoint: 'night',
          lineItems: [
            {
              billableService: 'consultation',
              lineItemOrder: 0,
              price: 12.5,
              priceName: 'Card',
              quantity: 2,
              status: 'PENDING',
            },
            {
              billableService: 'blood-count',
              lineItemOrder: 1,
              price: 18,
              priceName: '',
              quantity: 1,
              status: 'PENDING',
            },
          ],
          patient: 'juan',
        },
        request: 'POST billing/bill',
      },
    ]);
    expect(showSnackbar).toHaveBeenCalledWith({ kind: 'success', title: 'Bill saved' });
    expect(navigate).toHaveBeenCalledWith({ to: '/openmrs/spa/home/billing/patient/juan/new-1' });
  });

  it('proposes the cash point of the last time and the way of paying of the other services', async () => {
    const user = userEvent.setup();
    localStorage.setItem('sihsalus:billing:cash-point', 'night');
    const getPrices = (cash: number, card: number) => [
      { uuid: `cash-${cash}`, method: 'cash', name: 'Cash', price: cash },
      { uuid: `card-${card}`, method: 'card', name: 'Card', price: card },
    ];
    startBillingServer({
      services: [
        { uuid: 'dressing', name: 'Dressing', prices: getPrices(5, 6), status: 'ENABLED' },
        { uuid: 'injection', name: 'Injection', prices: getPrices(3, 4), status: 'ENABLED' },
      ],
    });
    renderForm({ patientUuid: 'juan' });

    await addService(user, 'dres');
    expect(screen.getByRole('combobox', { name: 'Cash point' })).toHaveValue('night');
    // The server sends the prices in any order; the first method by name is always the one that is proposed.
    expect(screen.getByRole('combobox', { name: 'Price' })).toHaveValue('card-6');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Price' }), 'cash-5');
    await addService(user, 'inj');
    expect(
      screen.getAllByRole('combobox', { name: 'Price' }).map((field) => (field as HTMLSelectElement).value),
    ).toEqual(['cash-5', 'cash-3']);
  });

  it('charges a service once more when it is chosen again, and lets it be taken out', async () => {
    const user = userEvent.setup();
    startBillingServer();
    renderForm({ patientUuid: 'juan' });

    await addService(user, 'consult');
    await addService(user, 'consult');
    expect(readQuantities()).toEqual(['2']);
    expect(vi.mocked(Workspace2).mock.lastCall[0].hasUnsavedChanges).toBe(true);
    // The search is ready for the next one.
    expect(await findPicker()).toHaveFocus();

    await user.click(screen.getByRole('button', { name: 'Remove Consultation' }));
    expect(screen.queryByText('Total')).not.toBeInTheDocument();
  });

  it('demands a service, whole quantities and a cash point', async () => {
    const user = userEvent.setup();
    const { sent } = startBillingServer();
    renderForm({ patientUuid: 'juan' });

    await findPicker();
    await save(user);
    expect(await screen.findByText('Add at least one service')).toBeInTheDocument();
    expect(screen.getByText('Required')).toBeInTheDocument();

    await addService(user, 'consult');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Cash point' }), 'Main cash point');
    await writeQuantity(user, 0, '1.5');
    await save(user);
    expect(await screen.findByText('Whole numbers only: 1, 2, 3…')).toBeInTheDocument();
    expect(sent).toEqual([]);
  });

  it('does not offer the services that cannot be charged', async () => {
    const user = userEvent.setup();
    startBillingServer();
    renderForm({ patientUuid: 'juan' });

    // One has no price and the other one is disabled.
    await user.type(await findPicker(), 'ultrasound');
    expect(screen.getByText('No service with a price has that name.')).toBeInTheDocument();
    await user.clear(await findPicker());
    await user.type(await findPicker(), 'surgery');
    expect(screen.getByText('No service with a price has that name.')).toBeInTheDocument();
  });

  it('changes a bill without losing what was removed from it', async () => {
    const user = userEvent.setup();
    const { desk, sent } = startBillingServer();
    const { closeWorkspace } = renderForm({ billUuid: 'unpaid', patientUuid: 'rosa' });

    await findPicker();
    expect(screen.getByRole('heading', { name: 'Edit bill' })).toBeInTheDocument();
    expect(readQuantities()).toEqual(['2', '3']);
    // What is already in the bill is removed in its page, with a reason.
    expect(screen.queryByRole('button', { name: 'Remove Consultation' })).not.toBeInTheDocument();
    await writeQuantity(user, 1, '4');
    await addService(user, 'labor');
    expect(screen.getByText('Total')).toHaveTextContent('PEN 40.00');
    await save(user, 'Save');

    await waitFor(() => expect(closeWorkspace).toHaveBeenCalled());
    expect(sent).toEqual([
      {
        body: {
          cashPoint: 'main',
          lineItems: [
            { uuid: 'line-visit', lineItemOrder: 0 },
            { uuid: 'line-twice', lineItemOrder: 1 },
            { uuid: 'line-drug', lineItemOrder: 2, quantity: 4 },
            {
              billableService: 'blood-count',
              lineItemOrder: 3,
              price: 18,
              priceName: '',
              quantity: 1,
              status: 'PENDING',
            },
          ],
        },
        request: 'POST billing/bill/unpaid',
      },
    ]);
    const { lines } = desk.bills.find(({ uuid }) => uuid === 'unpaid');
    expect(lines.map(({ voidReason }) => voidReason)).toEqual([undefined, 'It was twice', undefined, undefined]);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('is for the visit of the chart, and warns about its insurance and the other bills of the patient', async () => {
    const user = userEvent.setup();
    const { sent } = startBillingServer({ isInsured: true });
    renderForm({ patientUuid: 'rosa', visitUuid: 'yesterday' });

    expect(await screen.findByText('This patient already has bills to be paid')).toBeInTheDocument();
    expect(screen.getByText('0002 (PEN 21.50)')).toBeInTheDocument();
    expect(
      await screen.findByText('The SIS pays for this visit, but its validity has not been verified'),
    ).toBeInTheDocument();
    await addService(user, 'consult');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Cash point' }), 'Main cash point');
    await save(user);
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0].body.visit).toBe('yesterday');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('looks at the insurance of the active visit when nobody says for which one it is', async () => {
    startBillingServer({ isInsured: true });
    vi.mocked(useVisit).mockReturnValue({ activeVisit: { uuid: 'today' } } as ReturnType<typeof useVisit>);
    renderForm({ patientUuid: 'juan' });

    expect(
      await screen.findByText('The SIS pays for this visit, but its validity has not been verified'),
    ).toBeInTheDocument();
  });

  it('keeps what was typed when the server refuses it', async () => {
    const user = userEvent.setup();
    const { refused } = startBillingServer();
    refused.add('billing/bill');
    const { closeWorkspace } = renderForm({ patientUuid: 'juan' });

    await addService(user, 'consult');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Cash point' }), 'Main cash point');
    await save(user);
    expect(await screen.findByText('The bill could not be saved')).toBeInTheDocument();
    expect(readQuantities()).toEqual(['1']);
    expect(closeWorkspace).not.toHaveBeenCalled();
    expect(localStorage.getItem('sihsalus:billing:cash-point')).toBeNull();
  });

  it('says that somebody else removed the bill', async () => {
    startBillingServer({ bills: [{ ...unpaid, voidReason: 'It was made twice' }] });
    renderForm({ billUuid: 'unpaid', patientUuid: 'rosa' });

    expect(await screen.findByText('This is no longer here')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
  });

  describe('when no bill can be made', () => {
    it.each([
      { changes: { cashPoints: [] }, notice: 'No cash points have been added yet.' },
      { changes: { services: [] }, notice: 'No service has a price yet' },
    ])('says it: $notice', async ({ changes, notice }) => {
      startBillingServer(changes);
      renderForm({ patientUuid: 'juan' });

      expect(await screen.findByText(notice)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Create bill' })).not.toBeInTheDocument();
    });

    it('says that the user is not registered as staff', async () => {
      const user = userEvent.setup();
      startBillingServer();
      signIn({ isProvider: false });
      const { closeWorkspace } = renderForm({ patientUuid: 'juan' });

      expect(await screen.findByText('Your user is not registered as staff, so it cannot charge')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Close' }));
      expect(closeWorkspace).toHaveBeenCalled();
    });
  });
});
