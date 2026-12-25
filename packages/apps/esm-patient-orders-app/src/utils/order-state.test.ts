import type { Order } from '@openmrs/esm-patient-common-lib';
import { getOrderState, getReplacedOrderUuids, isWithinDays, type OrderState } from './order-state';

const now = new Date(2026, 11, 23, 10);
const order = {
  uuid: 'order-uuid',
  action: 'NEW',
  autoExpireDate: null,
  dateActivated: '2026-12-20T08:00:00.000',
  dateStopped: null,
  fulfillerStatus: null,
  previousOrder: null,
  scheduledDate: null,
} as unknown as Order;

describe('getOrderState', () => {
  it.each<{ changes: Partial<Order>; state: OrderState; reason: string }>([
    { changes: {}, state: 'pending', reason: 'nobody has taken it yet' },
    { changes: { fulfillerStatus: 'RECEIVED' }, state: 'received', reason: 'the service received it' },
    { changes: { fulfillerStatus: 'ON_HOLD' }, state: 'onHold', reason: 'the service put it on hold' },
    { changes: { fulfillerStatus: 'DECLINED' }, state: 'declined', reason: 'somebody cancelled it' },
    { changes: { dateStopped: '2026-12-21T08:00:00.000' }, state: 'discontinued', reason: 'it was stopped' },
    { changes: { autoExpireDate: '2026-12-22T08:00:00.000' }, state: 'expired', reason: 'its time is over' },
    { changes: { autoExpireDate: '2026-12-24T08:00:00.000' }, state: 'pending', reason: 'it has not expired yet' },
    {
      changes: { fulfillerStatus: 'COMPLETED', dateStopped: '2026-12-21T08:00:00.000' },
      state: 'completed',
      reason: 'it was attended before it was stopped',
    },
  ])('is $state when $reason', ({ changes, state }) => {
    expect(getOrderState({ ...order, ...changes }, new Set(), now)).toBe(state);
  });

  it('is replaced when a later order revises it, although signing that one declined it', () => {
    const revision = {
      ...order,
      uuid: 'revision-uuid',
      action: 'REVISE',
      previousOrder: { uuid: order.uuid },
    } as Order;
    const stopped = { ...order, dateStopped: '2026-12-21T08:00:00.000', fulfillerStatus: 'DECLINED' } as Order;
    const replaced = getReplacedOrderUuids([revision, stopped]);

    expect(getOrderState(stopped, replaced, now)).toBe('replaced');
    expect(getOrderState(revision, replaced, now)).toBe('pending');
  });

  it('is not replaced by its renewal', () => {
    const renewal = { ...order, uuid: 'renewal-uuid', action: 'RENEW', previousOrder: { uuid: order.uuid } } as Order;

    expect(getOrderState(order, getReplacedOrderUuids([renewal, order]), now)).toBe('pending');
  });
});

describe('isWithinDays', () => {
  const days: [Date, Date] = [new Date(2026, 11, 22), new Date(2026, 11, 23)];

  it.each<{ changes: Partial<Order>; state?: OrderState; isWithin: boolean; reason: string }>([
    { changes: { dateActivated: '2026-12-22T00:05:00.000' }, isWithin: true, reason: 'requested on the first day' },
    { changes: { dateActivated: '2026-12-23T23:55:00.000' }, isWithin: true, reason: 'requested on the last day' },
    { changes: {}, isWithin: false, reason: 'requested before' },
    { changes: { scheduledDate: '2026-12-23T00:00:00.000+0000' }, isWithin: true, reason: 'scheduled within the days' },
    { changes: { scheduledDate: '2026-12-21T00:00:00.000+0000' }, isWithin: true, reason: 'overdue and still waiting' },
    {
      changes: { scheduledDate: '2026-12-21T00:00:00.000+0000' },
      state: 'completed',
      isWithin: false,
      reason: 'scheduled before and already attended',
    },
    { changes: { scheduledDate: '2026-12-30T00:00:00.000+0000' }, isWithin: false, reason: 'scheduled for later' },
  ])('is $isWithin for an order $reason', ({ changes, state = 'pending', isWithin }) => {
    expect(isWithinDays({ ...order, ...changes }, state, days)).toBe(isWithin);
  });
});
