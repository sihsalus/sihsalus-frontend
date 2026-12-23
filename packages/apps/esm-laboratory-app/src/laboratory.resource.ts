import { openmrsFetch, restBaseUrl, useConfig } from '@openmrs/esm-framework';
import { fetchAllOrders } from '@openmrs/esm-patient-common-lib';
import dayjs, { type Dayjs } from 'dayjs';
import { useCallback, useMemo } from 'react';
import useSWR, { mutate } from 'swr';
import { type Config } from './config-schema';
import { useDateFilter } from './laboratory-date-filter';
import type { DateFilterContext, FulfillerStatus, Order, WorklistOrder } from './types';
import { extractPriorityFromInstructions } from './utils/priority-parser';

type DateRange = DateFilterContext['dateRange'];

// The server repeats the whole search for each page, so a few large pages cost less than many small ones.
const ordersPerPage = 500;
const previousDays = 30;
const pendingOrdersRefreshInterval = 60_000;
const closedStatuses: Array<FulfillerStatus> = ['COMPLETED', 'DECLINED', 'EXCEPTION'];
const scheduledUrgencies = ['65CF194E-05A7-4832-BA6D-9B7C9940A7C2', 'ON_SCHEDULED_DATE'];

const useLabOrdersDefaultParams: UseLabOrdersParams = {
  status: null,
  newOrdersOnly: false,
  excludeCanceled: true,
  includePatientId: false,
};

interface UseLabOrdersParams {
  status: FulfillerStatus;
  newOrdersOnly: boolean;
  excludeCanceled: boolean;
  includePatientId: boolean;
}

/** Day for which the laboratory received the order: the scheduled one, or the day it was requested. */
function getDueDate(order: Order): Dayjs {
  const { urgency } = extractPriorityFromInstructions(order.instructions, order.urgency);
  return scheduledUrgencies.includes(urgency?.toUpperCase()) && order.scheduledDate
    ? dayjs(order.scheduledDate.substring(0, 10)) // Only the day: its time zone could move it to another one.
    : dayjs(order.dateActivated);
}

/** Tells whether the order was requested or is scheduled within the chosen dates. */
export function isInDateRange(order: Order, [start, end]: DateRange): boolean {
  return [dayjs(order.dateActivated), getDueDate(order)].some(
    (date) => !date.isBefore(start, 'day') && !date.isAfter(end, 'day'),
  );
}

/**
 * Tells whether the order was due before the chosen dates and nobody has finished it. Dates that
 * ended before today are a query about the past, so they do not bring pending orders.
 */
export function isPendingFromBefore(order: Order, [start, end]: DateRange): boolean {
  return (
    !closedStatuses.includes(order.fulfillerStatus) &&
    getDueDate(order).isBefore(start, 'day') &&
    !dayjs(end).isBefore(dayjs(), 'day')
  );
}

/**
 * Custom hook for retrieving the laboratory orders of the dates chosen in the dashboard, plus those
 * still pending from the previous 30 days unless the user leaves them out.
 *
 * @param status - The fulfiller status to filter by (e.g. 'IN_PROGRESS', 'COMPLETED')
 * @param newOrdersOnly - Whether to return only new orders that haven't been picked (action=NEW|REVISE, fulfillerStatus=null)
 * @param excludeCanceled - Whether to exclude canceled, discontinued and expired orders
 * @param includePatientId - Whether to include patient identifiers in the response
 */
export function useLabOrders(params: Partial<UseLabOrdersParams> = useLabOrdersDefaultParams) {
  const definedParams = Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined));
  const { status, newOrdersOnly, excludeCanceled, includePatientId } = {
    ...useLabOrdersDefaultParams,
    ...definedParams,
  };
  const { dateRange, includePrevious } = useDateFilter();
  const { laboratoryOrderTypeUuid } = useConfig<Config>();

  const customRepresentation = `custom:(uuid,orderNumber,patient:(uuid,display,person:(uuid,display,age,birthdate,gender)${
    includePatientId ? ',identifiers' : ''
  }),concept:(uuid,display),action,careSetting:(uuid,display,description,careSettingType,display),previousOrder,dateActivated,scheduledDate,dateStopped,autoExpireDate,encounter:(uuid,display,visit:(uuid)),orderer:(uuid,display),orderReason,orderReasonNonCoded,orderType:(uuid,display,name,description,conceptClasses,parent),urgency,instructions,commentToFulfiller,display,fulfillerStatus,fulfillerComment,accessionNumber,specimenSource,laterality,clinicalHistory,frequency,numberOfRepeats)`;
  const url = [
    `${restBaseUrl}/order?orderTypes=${laboratoryOrderTypeUuid}`,
    `v=${customRepresentation}`,
    ...(status ? [`fulfillerStatus=${status}`] : newOrdersOnly ? ['includeNullFulfillerStatus=true'] : []),
    ...(excludeCanceled ? ['excludeCanceledAndExpired=true', 'excludeDiscontinueOrders=true'] : []),
    `activatedOnOrAfterDate=${dayjs(dateRange[0]).subtract(previousDays, 'day').startOf('day').toISOString()}`,
    `activatedOnOrBeforeDate=${dayjs(dateRange[1]).endOf('day').toISOString()}`,
    `limit=${ordersPerPage}`,
  ].join('&');

  const { data, error, mutate, isLoading, isValidating } = useSWR<Array<WorklistOrder>>(url, fetchAllOrders, {
    refreshInterval: closedStatuses.includes(status) ? 0 : pendingOrdersRefreshInterval,
  });

  const { labOrders, previousOrdersCount } = useMemo(() => {
    const orders = (data ?? []).filter(
      (order) =>
        !newOrdersOnly || ((order.action === 'NEW' || order.action === 'REVISE') && order.fulfillerStatus === null),
    );
    const ordersInRange = orders.filter((order) => isInDateRange(order, dateRange));
    const previousOrders = orders
      .filter((order) => !isInDateRange(order, dateRange) && isPendingFromBefore(order, dateRange))
      .map((order): WorklistOrder => ({ ...order, pendingSince: getDueDate(order).toDate() }));

    return {
      labOrders: includePrevious ? [...ordersInRange, ...previousOrders] : ordersInRange,
      previousOrdersCount: previousOrders.length,
    };
  }, [data, dateRange, includePrevious, newOrdersOnly]);

  return {
    labOrders,
    previousOrdersCount,
    isLoading,
    isError: error,
    mutate,
    isValidating,
  };
}

/** Number of orders in a list, or `null` while it is unknown: a zero would mean that nothing is pending. */
export function useLabOrdersCount(params: Partial<UseLabOrdersParams>): number | null {
  const { labOrders, isLoading, isError } = useLabOrders(params);
  return isLoading || (isError && !labOrders.length) ? null : labOrders.length;
}

export function setFulfillerStatus(orderId: string, status: FulfillerStatus, abortController: AbortController) {
  return openmrsFetch(`${restBaseUrl}/order/${orderId}/fulfillerdetails/`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    signal: abortController.signal,
    body: { fulfillerStatus: status },
  });
}

export function rejectLabOrder(orderId: string, comment: string, abortController: AbortController) {
  return openmrsFetch(`${restBaseUrl}/order/${orderId}/fulfillerdetails/`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    signal: abortController.signal,
    body: {
      fulfillerStatus: 'DECLINED',
      fulfillerComment: comment,
    },
  });
}

/**
 * Custom hook that returns a function to invalidate and refetch all lab orders.
 * Use this after mutations to ensure the UI reflects the latest data.
 */
export function useInvalidateLabOrders() {
  const { laboratoryOrderTypeUuid } = useConfig<Config>();

  return useCallback(() => {
    return mutate(
      (key) => typeof key === 'string' && key.startsWith(`${restBaseUrl}/order?orderTypes=${laboratoryOrderTypeUuid}`),
    );
  }, [laboratoryOrderTypeUuid]);
}
