export interface ServerLine {
  /** The name of a drug of the inventory, when it is not a service. */
  item?: string;
  price: number;
  priceName?: string;
  quantity: number;
  service?: string;
  uuid: string;
  voidReason?: string;
}

interface ServerPayment {
  amount: number;
  cashier: string;
  date: string;
  method: string;
  tendered: number;
  uuid: string;
  voidReason?: string;
}

export interface ServerBill {
  cashPoint: string;
  created: string;
  discount?: number;
  /** Where a line was deleted for good, the server leaves a hole. */
  lines: Array<ServerLine | null>;
  number: string;
  patient: string;
  payments: Array<ServerPayment>;
  status: string;
  uuid: string;
  visit?: string;
  voidReason?: string;
}

interface Named {
  name: string;
  uuid: string;
}

interface BillRecords {
  bills: Array<ServerBill>;
  cashPoints: Array<Named>;
  methods: Array<Named>;
  patients: Array<{ identifier: string; name: string; uuid: string }>;
  services: Array<Named>;
}

interface SentLine {
  billableService?: string;
  lineItemOrder: number;
  price?: number;
  priceName?: string;
  quantity?: number;
  status?: string;
  uuid?: string;
}

export const syntheticPatients = [
  { uuid: 'rosa', identifier: '78901234', name: 'Rosa Quispe - Huanca' },
  { uuid: 'juan', identifier: '45678901', name: 'Juan Noa' },
];

export const syntheticBills: Array<ServerBill> = [
  {
    uuid: 'partly',
    cashPoint: 'night',
    created: '2026-03-03T15:05:00.000+0000',
    lines: [{ uuid: 'line-count', price: 18, quantity: 1, service: 'blood-count' }],
    number: '0003',
    patient: 'juan',
    payments: [
      // The payments of before have the total of the bill as their amount.
      { uuid: 'first', amount: 18, cashier: 'Ana Tello', date: '2026-03-03T15:10:00Z', method: 'cash', tendered: 10 },
    ],
    status: 'POSTED',
  },
  {
    uuid: 'unpaid',
    cashPoint: 'main',
    created: '2026-03-02T15:05:00.000+0000',
    lines: [
      { uuid: 'line-visit', price: 10, priceName: 'Cash', quantity: 2, service: 'consultation' },
      null,
      { uuid: 'line-twice', price: 40, quantity: 1, service: 'ultrasound', voidReason: 'It was twice' },
      { uuid: 'line-drug', item: 'Paracetamol', price: 0.5, quantity: 3 },
    ],
    number: '0002',
    patient: 'rosa',
    payments: [],
    status: 'PENDING',
    visit: 'today',
  },
  {
    uuid: 'paid',
    cashPoint: 'main',
    created: '2026-03-01T15:05:00.000+0000',
    lines: [{ uuid: 'line-paid', price: 10, priceName: 'Cash', quantity: 1, service: 'consultation' }],
    number: '0001',
    patient: 'rosa',
    payments: [
      { uuid: 'whole', amount: 10, cashier: 'Ana Tello', date: '2026-03-01T15:10:00Z', method: 'cash', tendered: 20 },
    ],
    status: 'PAID',
  },
];

const addUp = (amounts: Array<number>) => Math.round(amounts.reduce((sum, amount) => sum + amount, 0) * 100) / 100;

const getTotal = ({ lines }: ServerBill) =>
  addUp(lines.filter((line) => line && !line.voidReason).map(({ price, quantity }) => price * quantity));

const getPrice = (bill: ServerBill) => getTotal(bill) - (bill.discount ?? 0);

const demandReason = (reason: string | null) => {
  if (!reason?.trim()) {
    throw new Error('[The reason is required]');
  }
  return reason;
};

/** What the billing module of OpenMRS does with the bills. */
export function keepBills(records: BillRecords, getNewUuid: () => string) {
  const { bills } = records;
  const find = (uuid: string) => bills.find((bill) => bill.uuid === uuid);
  const describe = (items: Array<Named>, uuid: string) => ({
    uuid,
    name: items.find((item) => item.uuid === uuid)?.name ?? 'Removed',
  });

  const read = (bill: ServerBill) => {
    const { identifier, name, uuid } = records.patients.find((patient) => patient.uuid === bill.patient);
    return {
      uuid: bill.uuid,
      amountAfterDiscount: getPrice(bill),
      cashPoint: describe(records.cashPoints, bill.cashPoint),
      dateCreated: bill.created,
      lineItems: bill.lines.map(
        (line) =>
          line && {
            uuid: line.uuid,
            billableService: line.service ? describe(records.services, line.service).name : null,
            item: line.item ?? null,
            price: line.price,
            priceName: line.priceName ?? null,
            quantity: line.quantity,
            voided: Boolean(line.voidReason),
          },
      ),
      patient: { uuid, display: `${identifier} - ${name}`, person: { display: name } },
      payments: bill.payments.map((payment) => ({
        uuid: payment.uuid,
        amount: payment.amount,
        amountTendered: payment.tendered,
        cashier: { person: { display: payment.cashier } },
        dateCreated: Date.parse(payment.date),
        instanceType: describe(records.methods, payment.method),
        voided: Boolean(payment.voidReason),
      })),
      receiptNumber: bill.number,
      status: bill.status,
      total: getTotal(bill),
      visit: bill.visit ? { uuid: bill.visit } : null,
      voided: Boolean(bill.voidReason),
    };
  };

  const search = (query: URLSearchParams) => {
    const conditions = {
      cashPointUuid: ({ cashPoint }: ServerBill, value: string) => cashPoint === value,
      patientName: ({ patient }: ServerBill, value: string) => {
        const { identifier, name } = records.patients.find(({ uuid }) => uuid === patient);
        return `${identifier} ${name}`.toLowerCase().includes(value.toLowerCase());
      },
      patientUuid: ({ patient }: ServerBill, value: string) => patient === value,
      status: ({ status }: ServerBill, value: string) => value.split(',').includes(status),
    };
    const asked = Object.entries(conditions).filter(([name]) => query.has(name));
    if (!asked.length) {
      throw new Error('The resource does not support the operation getAll');
    }
    const found = bills
      .filter((bill) => !bill.voidReason && asked.every(([name, isMet]) => isMet(bill, query.get(name))))
      .sort((first, second) => second.created.localeCompare(first.created));
    const start = Number(query.get('startIndex') ?? 0);
    return {
      results: found.slice(start, start + Number(query.get('limit') ?? 50)).map(read),
      ...(query.has('totalCount') ? { totalCount: found.length } : {}),
    };
  };

  const saveLines = (bill: ServerBill, sentLines: Array<SentLine>) => {
    if (bill.status !== 'PENDING') {
      throw new Error('[Line items can only be modified when the bill is in PENDING state]');
    }
    // The lines that do not come are deleted.
    bill.lines = sentLines.map(({ billableService, lineItemOrder: _order, status, uuid, ...values }) => {
      const saved = bill.lines.find((line) => line && line.uuid === uuid);
      if (!saved && !status) {
        throw new Error('not-null property references a null or transient value: BillLineItem.status');
      }
      return { ...(saved ?? { uuid: getNewUuid(), service: billableService }), ...values } as ServerLine;
    });
  };

  const save = (uuid: string | undefined, body: Record<string, unknown>) => {
    let bill = find(uuid);
    if (!bill) {
      if (!body.cashPoint) {
        throw new Error('Cash point cannot be null!');
      }
      bill = {
        uuid: getNewUuid(),
        cashPoint: '',
        created: new Date().toISOString(),
        lines: [],
        number: String(bills.length + 1).padStart(4, '0'),
        patient: String(body.patient),
        payments: [],
        status: 'PENDING',
        visit: String(body.visit ?? 'today'),
      };
      bills.push(bill);
    }
    if (body.cashPoint) {
      bill.cashPoint = String(body.cashPoint);
    }
    if (body.lineItems) {
      saveLines(bill, body.lineItems as Array<SentLine>);
    }
    return { uuid: bill.uuid };
  };

  const pay = (uuid: string, body: Record<string, unknown>) => {
    const bill = find(uuid);
    bill.payments.push({
      uuid: getNewUuid(),
      amount: Number(body.amount),
      cashier: 'Test User',
      date: new Date().toISOString(),
      method: String(body.instanceType),
      tendered: Number(body.amountTendered),
    });
    const paid = addUp(bill.payments.filter(({ voidReason }) => !voidReason).map(({ tendered }) => tendered));
    bill.status = paid >= getPrice(bill) ? 'PAID' : 'POSTED';
    return null;
  };

  return {
    pay,
    read: (uuid: string) => read(find(uuid)),
    remove: (uuid: string, reason: string | null) => {
      find(uuid).voidReason = demandReason(reason);
      return null;
    },
    removeLine: (uuid: string, reason: string | null) => {
      const bill = bills.find(({ lines }) => lines.some((line) => line?.uuid === uuid));
      bill.lines.find((line) => line?.uuid === uuid).voidReason = demandReason(reason);
      return null;
    },
    save,
    search,
  };
}
