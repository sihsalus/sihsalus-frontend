import { startBillingServer } from '../test-utils/billing-server';
import { syntheticBills } from '../test-utils/bills';
import { fetchBill, getPatientPaymentInformation, removeBill, summarize, updateBill } from './billing.resource';

const [partly, unpaid] = syntheticBills;

describe('getPatientPaymentInformation', () => {
  it('ignores malformed visit attributes while preserving valid billing information', () => {
    const result = getPatientPaymentInformation(
      [
        null,
        { attributeType: null, value: null },
        {
          attributeType: {
            name: 'Número de póliza',
            uuid: 'policy-number-uuid',
          },
          value: 'SIS-001',
        },
        {
          attributeType: {
            name: 'Otro atributo',
            uuid: 'other-uuid',
          },
          value: 'No mostrar',
        },
      ],
      new Set(['policy-number-uuid']),
    );

    expect(result).toEqual([
      {
        name: 'Número de póliza',
        uuid: 'policy-number-uuid',
        value: 'SIS-001',
      },
    ]);
  });
});

describe('A bill', () => {
  it('only charges what was not removed from it, whoever the patient is', async () => {
    startBillingServer();

    expect(await fetchBill('unpaid')).toMatchObject({
      due: 21.5,
      isOpen: true,
      lines: [
        { amount: 20, name: 'Consultation', priceName: 'Cash', quantity: 2 },
        { amount: 1.5, name: 'Paracetamol', priceName: '', quantity: 3 },
      ],
      number: '0002',
      paid: 0,
      // The server gives the identifier and the name in one text, with the same hyphen that the name may have.
      patient: { identifier: '78901234', name: 'Rosa Quispe - Huanca' },
      state: 'unpaid',
      total: 21.5,
    });
  });

  it('is paid with what was received, without the change', async () => {
    startBillingServer();

    // The payments of before have the total of the bill as their amount, even when they were only a part of it.
    expect(await fetchBill('partly')).toMatchObject({
      due: 8,
      isOpen: false,
      paid: 10,
      payments: [{ amount: 10, change: 0, method: 'Cash', receivedBy: 'Ana Tello' }],
      state: 'partlyPaid',
    });
    expect(await fetchBill('paid')).toMatchObject({
      due: 0,
      paid: 10,
      payments: [{ amount: 10, change: 10 }],
      state: 'paid',
    });
  });

  it('is due again when the server voided its payment, although it goes on calling it paid', async () => {
    startBillingServer({
      bills: [
        { ...partly, payments: [{ ...partly.payments[0], voidReason: 'It was of somebody else' }], status: 'PAID' },
      ],
    });

    expect(await fetchBill('partly')).toMatchObject({ due: 18, paid: 0, payments: [], state: 'unpaid' });
  });

  it('charges less after a discount', async () => {
    startBillingServer({ bills: [{ ...unpaid, discount: 1.5 }] });

    expect(await fetchBill('unpaid')).toMatchObject({ discount: 1.5, due: 20, total: 21.5 });
  });

  it.each([
    ['ADJUSTED', 'replaced'],
    ['CANCELLED', 'cancelled'],
    ['EXEMPTED', 'exempted'],
    ['PARTIALLY_REFUNDED', 'partlyRefunded'],
    ['REFUND_REQUESTED', 'refundRequested'],
    ['REFUNDED', 'refunded'],
  ])('that is %s for the server is not to be paid', async (status, state) => {
    startBillingServer({ bills: [{ ...unpaid, status }] });

    expect(await fetchBill('unpaid')).toMatchObject({ due: 0, isOpen: false, state });
  });

  it('has nothing to pay when its services were removed, as when an order is cancelled', async () => {
    startBillingServer({ bills: [{ ...unpaid, lines: [unpaid.lines[2]] }] });

    expect(await fetchBill('unpaid')).toMatchObject({ due: 0, isOpen: true, lines: [], state: 'nothingToPay' });
  });

  it('cannot change nor be paid once it is removed', async () => {
    const { desk } = startBillingServer();

    await expect(removeBill('unpaid', '')).rejects.toThrow();
    await removeBill('unpaid', 'Made twice & by mistake');
    expect(desk.bills[1].voidReason).toBe('Made twice & by mistake');
    expect(await fetchBill('unpaid')).toMatchObject({ due: 0, isOpen: false, state: 'removed' });
  });

  it('keeps why its lines were removed when others change', async () => {
    const { desk } = startBillingServer();

    await updateBill('unpaid', {
      cashPoint: 'night',
      lines: [{ price: 18, priceName: '', quantity: 1, service: 'blood-count' }],
      quantities: new Map([['line-visit', 5]]),
    });

    expect(desk.bills[1]).toMatchObject({
      cashPoint: 'night',
      lines: [
        { uuid: 'line-visit', price: 10, priceName: 'Cash', quantity: 5, service: 'consultation' },
        { uuid: 'line-twice', voidReason: 'It was twice' },
        { uuid: 'line-drug', item: 'Paracetamol', quantity: 3 },
        { uuid: 'new-1', price: 18, quantity: 1, service: 'blood-count' },
      ],
    });
  });
});

describe('summarize', () => {
  it('names the first ones and counts the rest', () => {
    expect(summarize([])).toBe('');
    expect(summarize(['One', 'Two', 'Three'])).toBe('One, Two, Three');
    expect(summarize(['One', 'Two', 'Three', 'Four', 'Five'])).toBe('One, Two, Three +2');
  });
});
