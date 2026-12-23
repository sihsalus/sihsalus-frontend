import { openmrsFetch, restBaseUrl, useAppContext, useConfig } from '@openmrs/esm-framework';
import { act, renderHook, waitFor } from '@testing-library/react';
import { createElement, type PropsWithChildren } from 'react';
import useSWR, { mutate, SWRConfig } from 'swr';
import {
  isInDateRange,
  isPendingFromBefore,
  useInvalidateLabOrders,
  useLabOrders,
  useLabOrdersCount,
} from './laboratory.resource';
import type { DateFilterContext, Order } from './types';

const mockOpenmrsFetch = vi.mocked(openmrsFetch);
const today: [Date, Date] = [new Date(2026, 11, 23), new Date(2026, 11, 23, 9)];
const lastWeek: [Date, Date] = [new Date(2026, 11, 14), new Date(2026, 11, 20)];

const labOrder = (overrides: Partial<Order> = {}) =>
  ({
    uuid: 'order-uuid',
    action: 'NEW',
    fulfillerStatus: null,
    urgency: 'ROUTINE',
    dateActivated: '2026-12-23T08:00:00',
    ...overrides,
  }) as Order;

const useDates = (context: Partial<DateFilterContext> = {}) =>
  vi.mocked(useAppContext).mockReturnValue({
    dateRange: today,
    setDateRange: vi.fn(),
    includePrevious: true,
    setIncludePrevious: vi.fn(),
    ...context,
  });

const wrapper = ({ children }: PropsWithChildren) =>
  createElement(SWRConfig, { value: { provider: () => new Map(), dedupingInterval: 0 } }, children);

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 23, 9), toFake: ['Date'] });
  vi.mocked(useConfig).mockReturnValue({ laboratoryOrderTypeUuid: 'lab-type' });
  mockOpenmrsFetch.mockReset();
  useDates();
});

afterEach(() => vi.useRealTimers());

describe('orders of the chosen dates', () => {
  const scheduledFor = (day: string) => ({ urgency: 'ON_SCHEDULED_DATE' as const, scheduledDate: `${day}T00:00:00` });

  it.each([
    ['requested today', {}, today, 'inRange'],
    ['requested the evening before', { dateActivated: '2026-12-22T17:00:00' }, today, 'pending'],
    [
      'in progress since another day',
      { dateActivated: '2026-12-10T10:00:00', fulfillerStatus: 'IN_PROGRESS' },
      today,
      'pending',
    ],
    ['completed on another day', { dateActivated: '2026-12-22T17:00:00', fulfillerStatus: 'COMPLETED' }, today, null],
    ['declined on another day', { dateActivated: '2026-12-22T17:00:00', fulfillerStatus: 'DECLINED' }, today, null],
    ['requested before dates that already ended', { dateActivated: '2026-12-10T10:00:00' }, lastWeek, null],
    ['scheduled for today', { dateActivated: '2026-12-10T10:00:00', ...scheduledFor('2026-12-23') }, today, 'inRange'],
    [
      'scheduled for yesterday',
      { dateActivated: '2026-12-10T10:00:00', ...scheduledFor('2026-12-22') },
      today,
      'pending',
    ],
    ['scheduled for another day', { dateActivated: '2026-12-22T10:00:00', ...scheduledFor('2026-12-30') }, today, null],
    [
      'scheduled through its priority',
      {
        dateActivated: '2026-12-22T10:00:00',
        scheduledDate: '2026-12-30T00:00:00',
        instructions: 'Ayunas ||priorityUuid:65cf194e-05a7-4832-ba6d-9b7c9940a7c2||',
      },
      today,
      null,
    ],
  ] as Array<[string, Partial<Order>, [Date, Date], string | null]>)(
    'places an order %s',
    (_, order, dates, expected) => {
      const place = isInDateRange(labOrder(order), dates)
        ? 'inRange'
        : isPendingFromBefore(labOrder(order), dates)
          ? 'pending'
          : null;

      expect(place).toBe(expected);
    },
  );
});

describe('useLabOrders', () => {
  const orders = [
    labOrder({ uuid: 'today' }),
    labOrder({ uuid: 'yesterday', dateActivated: '2026-12-22T17:00:00' }),
    labOrder({ uuid: 'renewed', action: 'RENEW' }),
  ];

  it('lists the orders of today first, then those still pending, and counts the latter', async () => {
    mockOpenmrsFetch.mockResolvedValue({ ok: true, data: { results: orders } } as never);
    const { result } = renderHook(() => useLabOrders({ newOrdersOnly: true }), { wrapper });

    await waitFor(() => expect(result.current.labOrders.map(({ uuid }) => uuid)).toEqual(['today', 'yesterday']));
    expect(result.current.previousOrdersCount).toBe(1);
    expect(result.current.labOrders[0].pendingSince).toBeUndefined();
    expect(result.current.labOrders[1].pendingSince).toEqual(new Date(2026, 11, 22, 17));

    const url = new URL(String(mockOpenmrsFetch.mock.calls[0][0]), 'https://example.org');
    expect(url.searchParams.get('includeNullFulfillerStatus')).toBe('true');
    expect(url.searchParams.get('limit')).toBe('500');
    expect(url.searchParams.get('activatedOnOrAfterDate')).toBe(new Date(2026, 10, 23).toISOString());
    expect(url.searchParams.get('activatedOnOrBeforeDate')).toBe(new Date(2026, 11, 23, 23, 59, 59, 999).toISOString());
  });

  it('leaves out the pending orders of previous days on request and still counts them', async () => {
    useDates({ includePrevious: false });
    mockOpenmrsFetch.mockResolvedValue({ ok: true, data: { results: orders } } as never);
    const { result } = renderHook(() => useLabOrders({ newOrdersOnly: true }), { wrapper });

    await waitFor(() => expect(result.current.labOrders.map(({ uuid }) => uuid)).toEqual(['today']));
    expect(result.current.previousOrdersCount).toBe(1);
  });
});

describe('useLabOrdersCount', () => {
  it('does not report zero orders while they load or when they could not be loaded', async () => {
    let reject: (error: Error) => void;
    mockOpenmrsFetch.mockImplementation(
      () =>
        new Promise((_, fail) => {
          reject = fail;
        }),
    );
    const { result } = renderHook(
      () => ({ count: useLabOrdersCount({ status: 'IN_PROGRESS' }), list: useLabOrders({ status: 'IN_PROGRESS' }) }),
      { wrapper },
    );
    expect(result.current.count).toBeNull();

    await waitFor(() => expect(mockOpenmrsFetch).toHaveBeenCalledOnce());
    await act(async () => reject(new Error('Synthetic failure')));
    expect(result.current.list.isError).toBeDefined();
    expect(result.current.count).toBeNull();
  });

  it('reports zero once the server confirms that there are none', async () => {
    mockOpenmrsFetch.mockResolvedValue({ ok: true, data: { results: [] } } as never);
    const { result } = renderHook(() => useLabOrdersCount({ status: 'COMPLETED' }), { wrapper });

    await waitFor(() => expect(result.current).toBe(0));
  });
});

describe('laboratory cache refresh', () => {
  it('keeps existing rows visible until the replacement response arrives', async () => {
    const key = `${restBaseUrl}/order?orderTypes=lab-type&test=preserve-rows`;
    await mutate(key, ['existing-order'], { revalidate: false });
    let finish: (value: string[]) => void;
    const fetcher = vi.fn(
      () =>
        new Promise<string[]>((resolve) => {
          finish = resolve;
        }),
    );
    const { result, unmount } = renderHook(() => ({
      orders: useSWR(key, fetcher, { revalidateOnMount: false }),
      refresh: useInvalidateLabOrders(),
    }));
    let refreshed: Promise<unknown>;
    act(() => {
      refreshed = result.current.refresh();
    });
    await waitFor(() => expect(fetcher).toHaveBeenCalledOnce());
    expect(result.current.orders.data).toEqual(['existing-order']);
    expect(result.current.orders.isLoading).toBe(false);

    await act(async () => {
      finish(['updated-order']);
      await refreshed;
    });
    expect(result.current.orders.data).toEqual(['updated-order']);
    unmount();
    await mutate(key, undefined, { revalidate: false });
  });
});
