import type { Order } from '@openmrs/esm-patient-common-lib';
import dayjs from 'dayjs';

/** Where an order can be, from what still has to be attended to what ended. */
export const orderStates = [
  'pending',
  'received',
  'inProgress',
  'onHold',
  'exception',
  'completed',
  'declined',
  'replaced',
  'discontinued',
  'expired',
] as const;
export type OrderState = (typeof orderStates)[number];

const waitingStates: ReadonlyArray<OrderState> = ['pending', 'received', 'inProgress', 'onHold'];

const statesByFulfillerStatus: Record<string, OrderState> = {
  RECEIVED: 'received',
  IN_PROGRESS: 'inProgress',
  ON_HOLD: 'onHold',
  EXCEPTION: 'exception',
  COMPLETED: 'completed',
  DECLINED: 'declined',
};

/** The orders that a later one replaces. OpenMRS stops them, and signing the new one declines them. */
export function getReplacedOrderUuids(orders: Array<Order>): ReadonlySet<string> {
  return new Set(
    orders.flatMap(({ action, previousOrder }) => (action === 'REVISE' && previousOrder ? [previousOrder.uuid] : [])),
  );
}

/** Whoever attends an order writes where it is, unless the order was stopped or expired before that. */
export function getOrderState(
  order: Order,
  replacedOrderUuids: ReadonlySet<string>,
  now: Date = new Date(),
): OrderState {
  const state = statesByFulfillerStatus[order.fulfillerStatus?.toUpperCase() ?? ''] ?? 'pending';

  if (state === 'completed') return state;
  if (replacedOrderUuids.has(order.uuid)) return 'replaced';
  if (state === 'declined') return state;
  if (order.dateStopped) return 'discontinued';
  if (order.autoExpireDate && new Date(order.autoExpireDate) < now) return 'expired';
  return state;
}

/** Only the day counts: with the hour, another time zone could move it to the day before. */
export function getScheduledDay({ scheduledDate }: Order): Date | null {
  return scheduledDate ? dayjs(scheduledDate.substring(0, 10)).toDate() : null;
}

/**
 * Whether an order belongs to a range of days: it was requested or it is scheduled within them. One that
 * was scheduled for earlier and is still waiting belongs too, so that nobody loses sight of it.
 */
export function isWithinDays(order: Order, state: OrderState, [start, end]: [Date, Date]): boolean {
  const isInRange = (date: Date | string) => !dayjs(date).isBefore(start, 'day') && !dayjs(date).isAfter(end, 'day');
  const scheduledDay = getScheduledDay(order);

  return (
    isInRange(order.dateActivated) ||
    (scheduledDay !== null && (isInRange(scheduledDay) || (scheduledDay < start && waitingStates.includes(state))))
  );
}
