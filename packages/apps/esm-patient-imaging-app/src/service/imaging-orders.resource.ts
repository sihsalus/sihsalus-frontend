import { openmrsFetch, restBaseUrl, useConfig } from '@openmrs/esm-framework';
import {
  type ClinicalReportPatient,
  fetchAllOrders,
  getOrderPriority,
  orderPriorities,
} from '@openmrs/esm-patient-common-lib';
import dayjs from 'dayjs';
import { useCallback } from 'react';
import useSWR, { useSWRConfig } from 'swr';
import type { ImagingConfig } from '../config-schema';

/** The exam is requested; then it is performed and waits for its report; then it is reported or rejected. */
export type ExamStage = 'toPerform' | 'toReport' | 'finished';
export type ExamStatus = 'RECEIVED' | 'IN_PROGRESS' | 'COMPLETED' | 'DECLINED';

export interface ImagingOrder {
  uuid: string;
  orderNumber?: string;
  dateActivated: string;
  scheduledDate?: string | null;
  urgency?: string;
  instructions?: string | null;
  /** Presumptive diagnosis. */
  orderReasonNonCoded?: string | null;
  fulfillerStatus?: string | null;
  fulfillerComment?: string | null;
  concept: { uuid: string; display: string };
  orderer?: { uuid: string; display?: string; person?: { display?: string } };
  encounter: { uuid: string; location?: { uuid: string; display?: string } | null };
  patient: ClinicalReportPatient & { uuid: string };
}

/** Another person moved the exam to another list after this one was read. */
export class ExamConflictError extends Error {
  constructor() {
    super('The imaging order changed.');
    this.name = 'ExamConflictError';
  }
}

const ordersKey = 'imaging-orders';
const pendingDays = 365;
const pageSize = 500;
const refreshInterval = 60_000;
const representation =
  'custom:(uuid,orderNumber,dateActivated,scheduledDate,urgency,instructions,orderReasonNonCoded,' +
  'fulfillerStatus,fulfillerComment,concept:(uuid,display),orderer:(uuid,display,person:(uuid,display)),' +
  'encounter:(uuid,location:(uuid,display)),patient:(uuid,display,' +
  'identifiers:(uuid,identifier,preferred,voided,identifierType:(uuid,display)),' +
  'person:(uuid,display,birthdate,gender)))';

// An order has no status until somebody of the service attends it.
const statusFilters: Record<ExamStage, Array<string>> = {
  toPerform: ['fulfillerStatus=RECEIVED&includeNullFulfillerStatus=true'],
  toReport: ['fulfillerStatus=IN_PROGRESS'],
  finished: ['fulfillerStatus=COMPLETED', 'fulfillerStatus=DECLINED'],
};

/** Day for which the exam is expected: the scheduled one, or the day it was requested. */
export function getDueDate(order: ImagingOrder) {
  return getOrderPriority(order) === 'scheduled' && order.scheduledDate
    ? dayjs(order.scheduledDate.substring(0, 10)) // Only the day: its time zone could move it to another one.
    : dayjs(order.dateActivated);
}

const isFutureExam = (order: ImagingOrder) => getDueDate(order).isAfter(dayjs(), 'day');

/** The most urgent first and, with the same priority, the one that has waited longest. Future exams go last. */
export function comparePendingOrders(a: ImagingOrder, b: ImagingOrder): number {
  // An exam scheduled for today or before waits like a routine one.
  const rank = (order: ImagingOrder) =>
    Math.min(orderPriorities.indexOf(getOrderPriority(order)), orderPriorities.indexOf('routine'));

  return (
    Number(isFutureExam(a)) - Number(isFutureExam(b)) ||
    rank(a) - rank(b) ||
    getDueDate(a).valueOf() - getDueDate(b).valueOf()
  );
}

/**
 * Exams of one stage. The pending ones cover a whole year, so that none is forgotten; the finished
 * ones, only the `days` that the user chooses. Without `enabled` nothing is read.
 */
export function useImagingOrders(stage: ExamStage, { days = pendingDays, enabled = true } = {}) {
  const { imagingOrderTypeUuid } = useConfig<ImagingConfig>();
  const since = dayjs().subtract(days, 'day').startOf('day').toISOString();
  const urls = statusFilters[stage].map(
    (status) =>
      `${restBaseUrl}/order?orderTypes=${imagingOrderTypeUuid}&${status}&excludeCanceledAndExpired=true` +
      `&excludeDiscontinueOrders=true&activatedOnOrAfterDate=${since}&limit=${pageSize}&v=${representation}`,
  );

  return useSWR<Array<ImagingOrder>, Error>(
    enabled ? [ordersKey, ...urls] : null,
    async () => {
      const orders = (await Promise.all(urls.map((url) => fetchAllOrders<ImagingOrder>(url)))).flat();
      return stage === 'finished'
        ? orders.sort((a, b) => dayjs(b.dateActivated).valueOf() - dayjs(a.dateActivated).valueOf())
        : orders.sort(comparePendingOrders);
    },
    { keepPreviousData: true, refreshInterval: stage === 'finished' ? 0 : refreshInterval },
  );
}

/** Takes the exam that moved out of the list that the user sees, and reads the lists again. */
export function useRefreshImagingOrders() {
  const { mutate } = useSWRConfig();
  return useCallback(
    (movedOrderUuid?: string) =>
      mutate<Array<ImagingOrder>>(
        (key) => Array.isArray(key) && key[0] === ordersKey,
        (orders) => orders?.filter(({ uuid }) => uuid !== movedOrderUuid),
      ),
    [mutate],
  );
}

/** What the server knows about the exam now, with its own clock: those of the hospital laptops are not reliable. */
export async function fetchExamStatus(orderUuid: string, signal?: AbortSignal) {
  const { data, headers } = await openmrsFetch<{ fulfillerStatus?: string | null; dateStopped?: string | null }>(
    `${restBaseUrl}/order/${orderUuid}?v=custom:(uuid,fulfillerStatus,dateStopped)`,
    { cache: 'no-store', signal },
  );
  const serverDate = headers?.get('Date');
  return {
    isStopped: Boolean(data.dateStopped),
    readOn: serverDate ? new Date(serverDate) : new Date(),
    status: data.fulfillerStatus ?? 'RECEIVED',
  };
}

export function setExamStatus(orderUuid: string, status: ExamStatus, comment?: string, signal?: AbortSignal) {
  return openmrsFetch(`${restBaseUrl}/order/${orderUuid}/fulfillerdetails/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal,
    body: { fulfillerStatus: status, ...(comment === undefined ? {} : { fulfillerComment: comment }) },
  });
}

/** Moves an exam only if it is still where the user saw it, so that two people do not attend it twice. */
export async function moveExam(order: ImagingOrder, status: ExamStatus, comment?: string, signal?: AbortSignal) {
  const current = await fetchExamStatus(order.uuid, signal);
  if (current.isStopped || current.status !== (order.fulfillerStatus ?? 'RECEIVED')) {
    throw new ExamConflictError();
  }
  await setExamStatus(order.uuid, status, comment, signal);
}
