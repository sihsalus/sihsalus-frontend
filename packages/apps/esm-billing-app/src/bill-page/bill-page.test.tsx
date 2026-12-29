import { launchWorkspace2, showModal, showSnackbar, UserHasAccess } from '@openmrs/esm-framework';
import { type RemovalModalProps } from '@openmrs/esm-patient-common-lib';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { useReactToPrint } from 'react-to-print';
import { renderWithSwr } from 'test-utils';
import { readAmounts, signIn, startBillingServer } from '../../test-utils/billing-server';
import { syntheticBills } from '../../test-utils/bills';
import BillPage from './bill-page.component';

vi.mock('react-to-print', () => ({ useReactToPrint: vi.fn() }));

const [partly, unpaid] = syntheticBills;
const print = vi.fn();

const openBill = async (address: string, title: string) => {
  renderWithSwr(
    <MemoryRouter initialEntries={[`/patient/${address}`]}>
      <Routes>
        <Route path="/" element={<p>Every bill</p>} />
        <Route path="/patient/:patientUuid/:billUuid" element={<BillPage />} />
      </Routes>
    </MemoryRouter>,
  );
  await screen.findByRole('heading', { name: title });
};

const getAmount = () => screen.getByRole('textbox', { name: 'Amount received (PEN)' });

/** Gives a reason in the window that asks for it, and removes. */
const confirmRemoval = async (reason: string) => {
  const { onRemove } = vi.mocked(showModal).mock.lastCall[1] as unknown as RemovalModalProps;
  await act(async () => {
    await onRemove(reason);
  });
};

describe('BillPage', () => {
  beforeEach(() => {
    vi.mocked(useReactToPrint).mockReturnValue(print);
  });

  it('says what is charged and what remains to be paid', async () => {
    const user = userEvent.setup();
    startBillingServer();
    await openBill('rosa/unpaid', 'Bill 0002');

    // Neither the service that was removed nor the hole of a deleted one is there.
    expect(readAmounts('Services')).toEqual([
      ['Consultation2 × PEN 10.00 · Cash', 'PEN 20.00', 'Remove Consultation'],
      ['Paracetamol3 × PEN 0.50', 'PEN 1.50', 'Remove Paracetamol'],
      ['Total', 'PEN 21.50'],
      ['Paid', 'PEN 0.00'],
      ['Balance', 'PEN 21.50'],
    ]);
    expect(screen.queryByRole('table', { name: 'Payments' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    expect(launchWorkspace2).toHaveBeenCalledWith('billing-desk-form-workspace', {
      billUuid: 'unpaid',
      patientUuid: 'rosa',
    });
  });

  it('says who received each payment and the change that was given', async () => {
    startBillingServer();
    await openBill('rosa/paid', 'Bill 0001');

    expect(readAmounts('Payments')).toEqual([
      [
        expect.stringMatching(/^Cash.*2026.*Received by Ana TelloHanded over PEN 20\.00, change PEN 10\.00$/),
        'PEN 10.00',
      ],
    ]);
    expect(screen.getByRole('button', { name: 'Print' })).toBeInTheDocument();
    // A paid bill can neither be charged nor changed.
    expect(screen.queryByRole('region', { name: 'Charge the bill' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remove bill' })).not.toBeInTheDocument();
  });

  it('shows the header of the patient only when the bill is theirs', async () => {
    startBillingServer();
    await openBill('juan/unpaid', 'Bill 0002');

    expect(document.querySelector('[data-extension-slot-name="patient-header-slot"]')).not.toBeInTheDocument();
  });

  it('says that a bill cannot be read', async () => {
    startBillingServer();
    renderWithSwr(
      <MemoryRouter initialEntries={['/patient/rosa/nothing']}>
        <Routes>
          <Route path="/patient/:patientUuid/:billUuid" element={<BillPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Error State')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'All bills' })).toHaveAttribute('href', '/');
  });

  describe('when it is charged', () => {
    it('proposes the whole amount, and says the change', async () => {
      const user = userEvent.setup();
      const { sent } = startBillingServer();
      await openBill('rosa/unpaid', 'Bill 0002');

      expect(await screen.findByRole('radio', { name: 'Cash' })).toBeChecked();
      expect(getAmount()).toHaveValue('21.50');
      await user.clear(getAmount());
      await user.type(getAmount(), '50');
      expect(screen.getByRole('status')).toHaveTextContent('PEN 28.50');
      await user.click(screen.getByRole('button', { name: /^Charge/ }));

      await waitFor(() => expect(screen.queryByRole('region', { name: 'Charge the bill' })).not.toBeInTheDocument());
      expect(sent).toEqual([
        {
          body: { amount: 21.5, amountTendered: 50, instanceType: 'cash' },
          request: 'POST billing/bill/unpaid/payment',
        },
      ]);
      const [{ subtitle, ...notice }] = vi.mocked(showSnackbar).mock.lastCall;
      expect(notice).toEqual({ kind: 'success', title: 'Payment recorded' });
      expect(String(subtitle).replace(/\s/g, ' ')).toBe('Change: PEN 28.50');
      expect(readAmounts('Payments')).toEqual([[expect.stringContaining('Received by Test User'), 'PEN 21.50']]);
      expect(readAmounts('Services').at(-1)).toEqual(['Balance', 'PEN 0.00']);
      expect(screen.getByRole('button', { name: 'Print' })).toHaveFocus();
    });

    it('records a part of it, and asks for the rest', async () => {
      const user = userEvent.setup();
      const { sent } = startBillingServer();
      await openBill('rosa/unpaid', 'Bill 0002');

      await user.click(await screen.findByRole('radio', { name: 'Card' }));
      expect(screen.getByText('The prices of this bill are for Cash.')).toBeInTheDocument();
      await user.clear(getAmount());
      await user.type(getAmount(), '10,5');
      expect(screen.getByText('Will remain to be paid')).toHaveTextContent('PEN 11.00');
      await user.click(screen.getByRole('button', { name: /^Charge/ }));

      await waitFor(() => expect(getAmount()).toHaveValue('11.00'));
      expect(sent.map(({ body }) => body)).toEqual([{ amount: 10.5, amountTendered: 10.5, instanceType: 'card' }]);
      expect(readAmounts('Services').slice(-2)).toEqual([
        ['Paid', 'PEN 10.50'],
        ['Balance', 'PEN 11.00'],
      ]);
      // Its services cannot change after the first payment.
      expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Remove Consultation' })).not.toBeInTheDocument();
    });

    it('demands how it is paid and a real amount', async () => {
      const user = userEvent.setup();
      const { sent } = startBillingServer();
      await openBill('juan/partly', 'Bill 0003');

      const charge = await screen.findByRole('button', { name: /^Charge/ });
      expect(getAmount()).toHaveValue('8.00');
      await user.clear(getAmount());
      await user.type(getAmount(), '0');
      await user.click(charge);
      expect(await screen.findByText('Enter an amount above zero, such as 12.50')).toBeInTheDocument();
      expect(screen.getByText('Required')).toBeInTheDocument();
      expect(sent).toEqual([]);
    });

    it('charges nothing when somebody else already did it', async () => {
      const user = userEvent.setup();
      const { desk, sent } = startBillingServer();
      await openBill('rosa/unpaid', 'Bill 0002');

      const charge = await screen.findByRole('button', { name: /^Charge/ });
      Object.assign(
        desk.bills.find(({ uuid }) => uuid === 'unpaid'),
        { payments: [{ ...partly.payments[0], amount: 21.5, tendered: 21.5 }], status: 'PAID' },
      );
      await user.click(charge);

      expect(await screen.findByText('Somebody changed this bill, and nothing was charged')).toBeInTheDocument();
      await waitFor(() => expect(readAmounts('Services').at(-1)).toEqual(['Balance', 'PEN 0.00']));
      expect(screen.queryByRole('button', { name: /^Charge/ })).not.toBeInTheDocument();
      // The notice does not go away before somebody reads it.
      expect(screen.getByText('Somebody changed this bill, and nothing was charged')).toBeInTheDocument();
      expect(sent).toEqual([]);
    });

    it('asks to check the payments when the server does not confirm one', async () => {
      const user = userEvent.setup();
      const { refused } = startBillingServer();
      refused.add('billing/bill/payment');
      await openBill('rosa/unpaid', 'Bill 0002');

      await user.click(await screen.findByRole('button', { name: /^Charge/ }));
      expect(await screen.findByText('The payment could not be confirmed')).toBeInTheDocument();
      expect(screen.getByText(/Check whether it is among the payments of the bill/)).toBeInTheDocument();
      expect(getAmount()).toHaveValue('21.50');
      expect(showSnackbar).not.toHaveBeenCalled();
    });

    it('warns when the public insurance pays for the visit', async () => {
      startBillingServer({ isInsured: true });
      await openBill('rosa/unpaid', 'Bill 0002');

      expect(
        await screen.findByText('The SIS pays for this visit, but its validity has not been verified'),
      ).toBeInTheDocument();
    });

    it('says why somebody cannot do it', async () => {
      startBillingServer();
      signIn({ isProvider: false });
      await openBill('rosa/unpaid', 'Bill 0002');

      expect(screen.getByText('Your user is not registered as staff, so it cannot charge')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /^Charge/ })).not.toBeInTheDocument();
    });

    it('says that there are no payment methods', async () => {
      startBillingServer({ methods: [] });
      await openBill('rosa/unpaid', 'Bill 0002');

      expect(await screen.findByText('No payment methods have been added yet.')).toBeInTheDocument();
    });
  });

  describe('when something is removed', () => {
    it('keeps the reason of a service, and leaves the last one to the bill', async () => {
      const user = userEvent.setup();
      const { desk } = startBillingServer();
      await openBill('rosa/unpaid', 'Bill 0002');

      await user.click(screen.getByRole('button', { name: 'Remove Consultation' }));
      expect(showModal).toHaveBeenCalledWith(
        'bill-removal-modal',
        expect.objectContaining({ asksReason: true, title: 'Remove Consultation?' }),
      );
      await confirmRemoval('It was not given');

      await waitFor(() =>
        expect(readAmounts('Services')).toEqual([
          ['Paracetamol3 × PEN 0.50', 'PEN 1.50'],
          ['Total', 'PEN 1.50'],
          ['Paid', 'PEN 0.00'],
          ['Balance', 'PEN 1.50'],
        ]),
      );
      const bill = desk.bills.find(({ uuid }) => uuid === 'unpaid');
      expect(bill.lines[0].voidReason).toBe('It was not given');
      expect(showSnackbar).toHaveBeenCalledWith({
        kind: 'success',
        subtitle: 'Consultation',
        title: 'Service removed',
      });
    });

    it('goes back to the list after a bill', async () => {
      const user = userEvent.setup();
      const { desk } = startBillingServer();
      await openBill('rosa/unpaid', 'Bill 0002');

      await user.click(screen.getByRole('button', { name: 'Remove bill' }));
      expect(showModal).toHaveBeenCalledWith(
        'bill-removal-modal',
        expect.objectContaining({ asksReason: true, title: 'Remove bill 0002?' }),
      );
      await confirmRemoval('It was made twice');

      expect(await screen.findByText('Every bill')).toBeInTheDocument();
      expect(desk.bills.find(({ uuid }) => uuid === 'unpaid').voidReason).toBe('It was made twice');
      expect(showSnackbar).toHaveBeenCalledWith({
        kind: 'success',
        subtitle: 'Rosa Quispe - Huanca',
        title: 'Bill removed',
      });
    });

    it('only lets the removed bill be read', async () => {
      startBillingServer({ bills: [{ ...unpaid, voidReason: 'It was made twice' }] });
      await openBill('rosa/unpaid', 'Bill 0002');

      expect(readAmounts('Services').at(-1)).toEqual(['Balance', 'PEN 0.00']);
      expect(screen.queryByRole('button')).not.toBeInTheDocument();
    });
  });

  it('prints a document that says what it is not', async () => {
    const user = userEvent.setup();
    startBillingServer();
    await openBill('rosa/paid', 'Bill 0001');

    await user.click(screen.getByRole('button', { name: 'Print' }));
    expect(print).toHaveBeenCalled();
    const { contentRef, documentTitle, onPrintError } = vi.mocked(useReactToPrint).mock.lastCall[0];
    // The name of the file must not say who the patient is.
    expect(documentTitle).toBe('Bill 0001');
    const paper = within(contentRef.current as HTMLElement);
    expect(paper.getByText('Statement of the bill 0001')).toBeInTheDocument();
    expect(paper.getByText('Synthetic hospital')).toBeInTheDocument();
    expect(paper.getByText('Rosa Quispe - Huanca')).toBeInTheDocument();
    expect(paper.getByText('78901234')).toBeInTheDocument();
    expect(paper.getByText(/It does not replace a tax invoice or receipt/)).toBeInTheDocument();

    onPrintError('print', new Error('Synthetic failure'));
    expect(showSnackbar).toHaveBeenCalledWith({
      kind: 'error',
      subtitle: 'Try again in a moment.',
      title: 'The bill could not be printed',
    });
  });

  describe('for whoever only consults it', () => {
    beforeEach(() => {
      vi.mocked(UserHasAccess).mockImplementation(({ fallback }) => <>{fallback}</>);
    });
    afterEach(() => {
      vi.mocked(UserHasAccess).mockImplementation(({ children }) => <>{children}</>);
    });

    it('offers to print it, but not to change nor charge it', async () => {
      startBillingServer();
      await openBill('rosa/unpaid', 'Bill 0002');

      expect(screen.getAllByRole('button').map(({ textContent }) => textContent)).toEqual(['Print']);
    });

    it('does not offer to remove a bill to whoever the server would refuse it', async () => {
      vi.mocked(UserHasAccess).mockImplementation(({ children, fallback, privilege }) => (
        <>{privilege.includes('Delete Cashier Bills') ? fallback : children}</>
      ));
      startBillingServer();
      await openBill('rosa/unpaid', 'Bill 0002');

      expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Remove bill' })).not.toBeInTheDocument();
    });
  });
});
