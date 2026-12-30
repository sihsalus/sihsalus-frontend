import {
  type FetchResponse,
  openmrsFetch,
  parseDate,
  useConfig,
  useOpenmrsFetchAll,
  useVisit,
} from '@openmrs/esm-framework';
import { type ListData, useListPagination } from '@openmrs/esm-patient-common-lib';
import useSWR from 'swr';
import { post, remove } from './billing-api';
import type { BillingConfig } from './config-schema';
import { apiBasePath } from './constants';

interface Named {
  name: string;
  uuid: string;
}

/** A line charges either a service or an item of the inventory, and only one of them has a name. */
interface ServerLine {
  billableService?: string | null;
  item?: string | null;
  price: number;
  priceName?: string | null;
  quantity: number;
  uuid: string;
  voided: boolean;
}

interface ServerPayment {
  amount: number;
  amountTendered: number;
  cashier?: { person?: { display: string } | null } | null;
  dateCreated: number;
  instanceType: Named;
  uuid: string;
  voided: boolean;
}

interface ServerBill {
  amountAfterDiscount: number;
  cashPoint: Named | null;
  dateCreated: string;
  lineItems: Array<ServerLine | null>;
  /** Its display is the identifier and the name, with a hyphen between them. */
  patient: { display: string; person: { display: string }; uuid: string };
  payments: Array<ServerPayment>;
  receiptNumber: string | null;
  status: string;
  total: number;
  uuid: string;
  visit: { uuid: string } | null;
  voided: boolean;
}

export type BillState =
  | 'cancelled'
  | 'exempted'
  | 'nothingToPay'
  | 'paid'
  | 'partlyPaid'
  | 'partlyRefunded'
  | 'refunded'
  | 'refundRequested'
  | 'removed'
  | 'replaced'
  | 'unpaid';

export interface BillLine {
  amount: number;
  name: string;
  price: number;
  /** The payment method of the price, when the service costs something else with another one. */
  priceName: string;
  quantity: number;
  uuid: string;
}

export interface BillPayment {
  /** What was paid of the bill, without the change. */
  amount: number;
  change: number;
  date: Date;
  method: string;
  /** Who received it. */
  receivedBy: string;
  uuid: string;
}

export interface Bill {
  cashPoint: Named | null;
  date: Date;
  discount: number;
  /** What remains to be paid. */
  due: number;
  /** Whether its services can still change. The server only lets them do it before the first payment. */
  isOpen: boolean;
  lines: Array<BillLine>;
  number: string;
  paid: number;
  patient: { identifier: string; name: string; uuid: string };
  payments: Array<BillPayment>;
  state: BillState;
  total: number;
  uuid: string;
  visitUuid?: string;
}

/** The states that depend on something else than what was paid. No screen of this application gives them. */
const otherStates: Record<string, BillState> = {
  ADJUSTED: 'replaced',
  CANCELLED: 'cancelled',
  EXEMPTED: 'exempted',
  PARTIALLY_REFUNDED: 'partlyRefunded',
  REFUND_REQUESTED: 'refundRequested',
  REFUNDED: 'refunded',
};

const statusesOfFilter = { due: 'PENDING,POSTED', paid: 'PAID' };
const everyStatus = [...Object.values(statusesOfFilter), ...Object.keys(otherStates)].join(',');

/** The server has no names to look for with a single letter. */
const shortestSearch = 2;

const representation =
  'v=custom:(uuid,voided,dateCreated,status,receiptNumber,total,amountAfterDiscount,patient:(uuid,display,person:(display)),visit:(uuid),cashPoint:(uuid,name),lineItems:(uuid,voided,item,billableService,quantity,price,priceName),payments:(uuid,voided,amount,amountTendered,dateCreated,instanceType:(uuid,name),cashier:(person:(display))))';

const getBillUrl = (uuid: string) => `${apiBasePath}bill/${uuid}?${representation}`;

export const roundToCents = (amount: number) => Math.round(amount * 100) / 100;

const addUp = (amounts: Array<number>) => roundToCents(amounts.reduce((total, amount) => total + amount, 0));

const getStateOfAmounts = (due: number, paid: number): BillState => {
  if (due) {
    return paid ? 'partlyPaid' : 'unpaid';
  }
  return paid ? 'paid' : 'nothingToPay';
};

function readBill(bill: ServerBill): Bill {
  const { amountAfterDiscount, patient, status, total, voided } = bill;
  const lines = bill.lineItems
    .filter((line) => line && !line.voided)
    .map(({ billableService, item, price, priceName, quantity, uuid }) => ({
      amount: roundToCents(price * quantity),
      name: billableService || item || '',
      price,
      priceName: priceName ?? '',
      quantity,
      uuid,
    }));
  const payments = bill.payments
    .filter(({ voided }) => !voided)
    .map(({ amount, amountTendered, cashier, dateCreated, instanceType, uuid }) => {
      // The payments of before have the total of the bill as their amount, even when they were only a part of it.
      const paidOfBill = Math.min(amount, amountTendered);
      return {
        amount: paidOfBill,
        change: roundToCents(amountTendered - paidOfBill),
        date: new Date(dateCreated),
        method: instanceType.name,
        receivedBy: cashier?.person?.display ?? '',
        uuid,
      };
    })
    .sort((first, second) => first.date.getTime() - second.date.getTime());
  const paid = Math.min(addUp(payments.map(({ amount }) => amount)), amountAfterDiscount);
  const otherState = voided ? 'removed' : otherStates[status];
  // Nobody has to pay the rest of a bill that was removed, cancelled, exempted or refunded.
  const due = otherState ? 0 : roundToCents(amountAfterDiscount - paid);
  const [identifier] = patient.display.split(' - ');

  return {
    cashPoint: bill.cashPoint,
    date: parseDate(bill.dateCreated),
    discount: roundToCents(total - amountAfterDiscount),
    due,
    isOpen: status === 'PENDING' && !voided,
    lines,
    number: bill.receiptNumber ?? '',
    paid,
    patient: { identifier, name: patient.person.display, uuid: patient.uuid },
    payments,
    state: otherState ?? getStateOfAmounts(due, paid),
    total,
    uuid: bill.uuid,
    visitUuid: bill.visit?.uuid,
  };
}

export const canBePaid = ({ due }: Bill) => due > 0;

const itemsInSight = 3;

/** The first ones, and how many more there are. */
export const summarize = (items: Array<string>) =>
  items.slice(0, itemsInSight).join(', ') + (items.length > itemsInSight ? ` +${items.length - itemsInSight}` : '');

/** What a bill is for, in a few words. */
export const summarizeLines = (lines: Array<BillLine>) => summarize([...new Set(lines.map(({ name }) => name))]);

export interface BillFilter {
  cashPoint: string;
  /** The name or an identifier of a patient. */
  search: string;
  state: '' | keyof typeof statusesOfFilter;
}

/** The bills of every patient, one page at a time and the newest first. */
export function useBills({ cashPoint, search, state }: BillFilter): ListData<Bill> {
  const patientName = search.trim().length < shortestSearch ? '' : search.trim();
  const page = useListPagination(JSON.stringify([cashPoint, patientName, state]));
  const { data, error, isLoading, mutate } = useSWR<
    FetchResponse<{ results: Array<ServerBill>; totalCount: number }>,
    Error
  >(
    [
      // The server refuses to list them without any condition, so all of their states are one.
      `${apiBasePath}bill?${representation}&status=${state ? statusesOfFilter[state] : everyStatus}`,
      cashPoint && `cashPointUuid=${cashPoint}`,
      patientName && `patientName=${encodeURIComponent(patientName)}`,
      `limit=${page.pageSize}&startIndex=${(page.currentPage - 1) * page.pageSize}&totalCount=true`,
    ]
      .filter(Boolean)
      .join('&'),
    openmrsFetch,
    { keepPreviousData: true },
  );

  return {
    error,
    isLoading,
    onRefresh: () => mutate(),
    pagination: { ...page, totalItems: data?.data?.totalCount ?? 0 },
    rows: data?.data?.results.map(readBill),
  };
}

/** Every bill of a patient, the newest first. */
export function usePatientBills(patientUuid: string) {
  const { data, error, isLoading, mutate } = useOpenmrsFetchAll<ServerBill>(
    `${apiBasePath}bill?${representation}&patientUuid=${patientUuid}`,
  );
  return { data: data?.map(readBill), error, isLoading, refresh: () => mutate() };
}

export function useBill(uuid?: string) {
  const { data, error, isLoading, mutate } = useSWR<FetchResponse<ServerBill>, Error>(
    uuid ? getBillUrl(uuid) : null,
    openmrsFetch,
  );
  return { data: data?.data && readBill(data.data), error, isLoading, refresh: () => mutate() };
}

const fetchServerBill = async (uuid: string) => (await openmrsFetch<ServerBill>(getBillUrl(uuid))).data;

/** A bill as it is now, because somebody else may have changed it since it was shown. */
export const fetchBill = async (uuid: string) => readBill(await fetchServerBill(uuid));

export interface NewLine {
  price: number;
  priceName: string;
  quantity: number;
  service: string;
}

const toServerLine = ({ service, ...line }: NewLine, lineItemOrder: number) => ({
  ...line,
  billableService: service,
  lineItemOrder,
  status: 'PENDING',
});

/** Makes a bill for the active visit, unless it is for another one, and gives its identifier. */
export async function createBill({
  lines,
  ...bill
}: {
  cashPoint: string;
  lines: Array<NewLine>;
  patient: string;
  visit?: string;
}): Promise<string> {
  const { data } = await post('bill?v=custom:(uuid)', { ...bill, lineItems: lines.map(toServerLine) });
  return data.uuid;
}

/** Changes how many times each line is charged, and adds others at the end. */
export async function updateBill(
  uuid: string,
  { cashPoint, lines, quantities }: { cashPoint: string; lines: Array<NewLine>; quantities: Map<string, number> },
) {
  const { lineItems } = await fetchServerBill(uuid);
  // The server deletes the lines that do not come back to it, and with them why the removed ones were removed.
  const savedLines = lineItems.filter(Boolean).map((line, lineItemOrder) => ({
    uuid: line.uuid,
    lineItemOrder,
    ...(!line.voided && quantities.has(line.uuid) ? { quantity: quantities.get(line.uuid) } : {}),
  }));
  await post(`bill/${uuid}`, {
    cashPoint,
    lineItems: [...savedLines, ...lines.map((line, index) => toServerLine(line, savedLines.length + index))],
  });
}

/** Records a payment, which the server does not let anybody correct afterwards. */
export const payBill = (uuid: string, { due, method, received }: { due: number; method: string; received: number }) =>
  post(`bill/${uuid}/payment`, { amount: Math.min(due, received), amountTendered: received, instanceType: method });

export const removeBill = (uuid: string, reason: string) => remove(`bill/${uuid}`, reason);
export const removeBillLine = (uuid: string, reason: string) => remove(`billLineItem/${uuid}`, reason);

interface VisitPaymentAttribute {
  attributeType?: {
    display?: string;
    name?: string;
    uuid?: string;
  } | null;
  value?: unknown;
}

export function getPatientPaymentInformation(attributes: Array<unknown>, paymentAttributeTypeUuids: Set<string>) {
  return attributes.flatMap((attribute) => {
    if (!attribute || typeof attribute !== 'object') {
      return [];
    }

    const paymentAttribute = attribute as VisitPaymentAttribute;
    const attributeType = paymentAttribute.attributeType;

    if (!attributeType?.uuid || !paymentAttributeTypeUuids.has(attributeType.uuid)) {
      return [];
    }

    return [
      {
        name: attributeType.name ?? attributeType.display ?? '',
        uuid: attributeType.uuid,
        value: paymentAttribute.value,
      },
    ];
  });
}

export const usePatientPaymentInfo = (patientUuid: string) => {
  const { patientCategory } = useConfig<BillingConfig>();
  const { currentVisit } = useVisit(patientUuid);
  const attributes = currentVisit?.attributes ?? [];
  const paymentAttributeTypeUuids = new Set([patientCategory.insuranceScheme, patientCategory.policyNumber]);

  return getPatientPaymentInformation(attributes, paymentAttributeTypeUuids);
};
