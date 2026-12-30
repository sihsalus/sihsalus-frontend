import { type FetchResponse, openmrsFetch, restBaseUrl, useConfig } from '@openmrs/esm-framework';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { PropsWithChildren } from 'react';
import { SWRConfig } from 'swr';
import { mockConfig } from '../../test-utils/queue-entry';
import type { Config } from '../config-schema';
import { useEmergencyQueueEntries, useMutateEmergencyQueueEntries } from './emergency.resource';

const mockFetch = vi.mocked(openmrsFetch);
const [ana, luis] = [{ uuid: 'ana' }, { uuid: 'luis' }];
const secondPageUrl = 'http://backend:8080/ws/rest/v1/queue-entry?startIndex=200';

function wrapper({ children }: PropsWithChildren) {
  return (
    <SWRConfig value={{ provider: () => new Map(), shouldRetryOnError: false, dedupingInterval: 0 }}>
      {children}
    </SWRConfig>
  );
}

const page = (results: Array<{ uuid: string }>, nextPageUrl?: string) =>
  ({ data: { results, links: nextPageUrl ? [{ rel: 'next', uri: nextPageUrl }] : undefined } }) as FetchResponse;
const getRequest = (index = 0) => new URL(String(mockFetch.mock.calls[index][0]), 'https://synthetic.invalid');
const announceChange = (detail?: object) =>
  act(async () => {
    globalThis.dispatchEvent(new CustomEvent('queue-entry-updated', { detail }));
  });

beforeEach(() => {
  mockFetch.mockReset().mockResolvedValue(page([ana]));
  vi.mocked(useConfig<Config>).mockReturnValue({ ...mockConfig, autoRefreshInterval: 0 });
});

describe('useEmergencyQueueEntries', () => {
  it('reads everybody who is in the emergency service, in any of its queues', async () => {
    const { result } = renderHook(() => useEmergencyQueueEntries(), { wrapper });
    expect(result.current.queueEntries).toBeUndefined();

    await waitFor(() => expect(result.current.queueEntries).toEqual([ana]));
    const { pathname, searchParams } = getRequest();
    expect(pathname).toBe(`${restBaseUrl}/queue-entry`);
    expect(searchParams.get('location')).toBe(mockConfig.upssEmergencyLocationUuid || mockConfig.emergencyLocationUuid);
    expect(searchParams.get('isEnded')).toBe('false');
    for (const filter of ['queue', 'service', 'status']) expect(searchParams.has(filter)).toBe(false);
  });

  it('filters only when Colas de servicio asks for it', async () => {
    const filters = { locationUuid: 'location', serviceUuid: 'service', statusUuid: 'status' };
    const { result } = renderHook(() => useEmergencyQueueEntries(filters), { wrapper });
    await waitFor(() => expect(result.current.queueEntries).toEqual([ana]));

    const { searchParams } = getRequest();
    expect(searchParams.get('location')).toBe('location');
    expect(searchParams.get('service')).toBe('service');
    expect(searchParams.get('status')).toBe('status');
  });

  it('reads every page, even if the server calls itself by another name', async () => {
    mockFetch.mockResolvedValueOnce(page([ana], secondPageUrl)).mockResolvedValueOnce(page([luis]));
    const { result } = renderHook(() => useEmergencyQueueEntries(), { wrapper });

    await waitFor(() => expect(result.current.queueEntries).toEqual([ana, luis]));
    expect(mockFetch.mock.calls[1][0]).toBe(`${globalThis.location.origin}/ws/rest/v1/queue-entry?startIndex=200`);
  });

  it.each([
    ['is refused', () => mockFetch.mockRejectedValueOnce(Object.assign(new Error('Forbidden'), { status: 403 }))],
    ['has no list', () => mockFetch.mockResolvedValueOnce({ data: null } as FetchResponse)],
    ['repeats a page', () => mockFetch.mockResolvedValue(page([ana], secondPageUrl))],
    [
      'fails in the second page',
      () =>
        mockFetch
          .mockResolvedValueOnce(page([ana], secondPageUrl))
          .mockRejectedValueOnce(new Error('synthetic failure')),
    ],
  ])('never shows a part of the patients when a reading %s', async (_failure, fail) => {
    fail();
    const { result } = renderHook(() => useEmergencyQueueEntries(), { wrapper });

    await waitFor(() => expect(result.current.error).toBeDefined());
    expect(result.current.queueEntries).toBeUndefined();
  });

  it('keeps the patients, with the error, when a later reading fails', async () => {
    const { result } = renderHook(() => useEmergencyQueueEntries(), { wrapper });
    await waitFor(() => expect(result.current.queueEntries).toEqual([ana]));

    mockFetch.mockRejectedValueOnce(new Error('synthetic failure'));
    await announceChange();

    await waitFor(() => expect(result.current.error).toBeDefined());
    expect(result.current.queueEntries).toEqual([ana]);
  });

  it('reads the list again when another module changes a patient', async () => {
    const { result } = renderHook(() => useEmergencyQueueEntries(), { wrapper });
    await waitFor(() => expect(result.current.queueEntries).toEqual([ana]));

    mockFetch.mockResolvedValueOnce(page([ana, luis]));
    await announceChange();

    await waitFor(() => expect(result.current.queueEntries).toEqual([ana, luis]));
  });

  it('does not read it again when whoever announces the change has already done it', async () => {
    const { result } = renderHook(() => useEmergencyQueueEntries(), { wrapper });
    await waitFor(() => expect(result.current.queueEntries).toEqual([ana]));

    await announceChange({ queueEntriesRevalidated: true });

    expect(mockFetch).toHaveBeenCalledOnce();
  });
});

it('reads the list once after a change made here', async () => {
  const { result } = renderHook(() => ({ ...useEmergencyQueueEntries(), ...useMutateEmergencyQueueEntries() }), {
    wrapper,
  });
  await waitFor(() => expect(result.current.queueEntries).toEqual([ana]));

  mockFetch.mockResolvedValue(page([luis]));
  await act(() => result.current.mutateEmergencyQueueEntries());

  expect(result.current.queueEntries).toEqual([luis]);
  expect(mockFetch).toHaveBeenCalledTimes(2);
});
