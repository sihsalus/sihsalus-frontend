import { openmrsFetch } from '@openmrs/esm-framework';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { SWRConfig } from 'swr';
import { mockImagingServer, mockOrder, mockOrderUrl } from '../../test-utils/imaging-service';
import {
  comparePendingOrders,
  ExamConflictError,
  type ExamStage,
  getDueDate,
  type ImagingOrder,
  moveExam,
  useImagingOrders,
} from './imaging-orders.resource';

const withoutCache = ({ children }: { children: ReactNode }) => (
  <SWRConfig value={{ provider: () => new Map(), shouldRetryOnError: false }}>{children}</SWRConfig>
);

const buildOrder = (uuid: string, changes: Partial<ImagingOrder>): ImagingOrder => ({ ...mockOrder, uuid, ...changes });

const getUuids = (orders: Array<ImagingOrder>) => orders.map(({ uuid }) => uuid);

describe('order of the pending exams', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-23T17:00:00.000Z'));
  });

  afterEach(() => vi.useRealTimers());

  it('puts the most urgent exam first and, with the same priority, the one that has waited longest', () => {
    const orders = [
      buildOrder('recent routine', { dateActivated: '2026-12-23T15:00:00.000+0000' }),
      buildOrder('old routine', { dateActivated: '2026-12-20T15:00:00.000+0000' }),
      buildOrder('urgent', { urgency: 'STAT', dateActivated: '2026-12-23T16:00:00.000+0000' }),
      buildOrder('emergency', {
        dateActivated: '2026-12-23T16:30:00.000+0000',
        instructions: '||priorityUuid:e724bdb6-2c75-4b6f-a00c-d43f2c372974||',
        urgency: 'STAT',
      }),
    ];

    expect(getUuids(orders.sort(comparePendingOrders))).toEqual([
      'emergency',
      'urgent',
      'old routine',
      'recent routine',
    ]);
  });

  it('leaves for the end an exam scheduled for another day, and not one scheduled for today', () => {
    const scheduled = { urgency: 'ON_SCHEDULED_DATE', dateActivated: '2026-12-01T15:00:00.000+0000' };
    const orders = [
      buildOrder('next week', { ...scheduled, scheduledDate: '2026-12-30T00:00:00.000-0500' }),
      buildOrder('requested today', { dateActivated: '2026-12-23T16:00:00.000+0000' }),
      buildOrder('for today', { ...scheduled, scheduledDate: '2026-12-23T00:00:00.000-0500' }),
    ];

    expect(getUuids(orders.sort(comparePendingOrders))).toEqual(['for today', 'requested today', 'next week']);
  });

  it('keeps the scheduled day in any time zone', () => {
    const order = buildOrder('scheduled', {
      scheduledDate: '2026-12-30T00:00:00.000+1400',
      urgency: 'ON_SCHEDULED_DATE',
    });

    expect(getDueDate(order).format('YYYY-MM-DD')).toBe('2026-12-30');
  });
});

describe('useImagingOrders', () => {
  const readStage = (stage: ExamStage, options?: Parameters<typeof useImagingOrders>[1]) =>
    renderHook(() => useImagingOrders(stage, options), { wrapper: withoutCache });

  it('shows as pending an exam that nobody has attended yet', async () => {
    mockImagingServer(
      buildOrder('new', { fulfillerStatus: null }),
      buildOrder('received', { fulfillerStatus: 'RECEIVED' }),
      buildOrder('performed', { fulfillerStatus: 'IN_PROGRESS' }),
    );
    const { result } = readStage('toPerform');

    await waitFor(() => expect(getUuids(result.current.data ?? [])).toEqual(['new', 'received']));
  });

  it('shows the reported and the rejected exams together, the newest first', async () => {
    mockImagingServer(
      buildOrder('reported', { fulfillerStatus: 'COMPLETED', dateActivated: '2026-12-20T15:00:00.000+0000' }),
      buildOrder('rejected', { fulfillerStatus: 'DECLINED', dateActivated: '2026-12-21T15:00:00.000+0000' }),
      buildOrder('pending', {}),
    );
    const { result } = readStage('finished', { days: 30 });

    await waitFor(() => expect(getUuids(result.current.data ?? [])).toEqual(['rejected', 'reported']));
  });

  it('reads nothing until it is needed', () => {
    mockImagingServer(mockOrder);
    readStage('finished', { enabled: false });

    expect(openmrsFetch).not.toHaveBeenCalled();
  });
});

describe('moveExam', () => {
  it('moves an exam that is still where the user saw it', async () => {
    const server = mockImagingServer(mockOrder);
    await moveExam(mockOrder, 'IN_PROGRESS');

    expect(server.writes).toEqual([[mockOrderUrl, { fulfillerStatus: 'IN_PROGRESS' }]]);
  });

  it('can clear the reason of an earlier rejection', async () => {
    const rejected = { ...mockOrder, fulfillerStatus: 'DECLINED', fulfillerComment: 'The patient left' };
    const server = mockImagingServer(rejected);
    await moveExam(rejected, 'RECEIVED', '');

    expect(server.writes).toEqual([[mockOrderUrl, { fulfillerStatus: 'RECEIVED', fulfillerComment: '' }]]);
  });

  it.each([
    ['somebody else performed', { fulfillerStatus: 'IN_PROGRESS' }],
    ['the clinician cancelled', { dateStopped: '2026-12-23T15:00:00.000+0000' }],
  ])('does not touch an exam that %s', async (_, change) => {
    const server = mockImagingServer(mockOrder);
    Object.assign(server.orders[0], change);

    await expect(moveExam(mockOrder, 'DECLINED', 'Duplicated')).rejects.toThrow(ExamConflictError);
    expect(server.writes).toEqual([]);
  });
});
