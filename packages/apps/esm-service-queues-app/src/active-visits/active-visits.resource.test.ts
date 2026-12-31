import { type FetchResponse, openmrsFetch } from '@openmrs/esm-framework';
import { renderHook, waitFor } from '@testing-library/react';
import dayjs from 'dayjs';
import { createElement, type ReactNode } from 'react';
import { SWRConfig } from 'swr';
import { getAllActiveVisits, useActiveVisits } from './active-visits.resource';

const mockOpenmrsFetch = vi.mocked(openmrsFetch);
const page = (results: Array<unknown>, more = false) =>
  ({
    ok: true,
    data: { results, links: more ? [{ rel: 'next' }] : [] },
  }) as FetchResponse<unknown>;

beforeEach(() => {
  mockOpenmrsFetch.mockReset();
});

describe('active visit location hierarchy', () => {
  it('loads visits for one exact operational location', async () => {
    mockOpenmrsFetch.mockResolvedValueOnce(page([])).mockResolvedValueOnce(page([]));

    await getAllActiveVisits('upss-uuid', '2026-07-16');

    const requestUrl = String(mockOpenmrsFetch.mock.calls[1]?.[0]);
    expect(requestUrl).toContain('/visit?');
    expect(new URL(requestUrl, 'https://example.invalid').searchParams.get('v')).toBe(
      'custom:(uuid,patient:(uuid),startDatetime)',
    );
    expect(requestUrl).toContain('fromStartDate=2026-07-16');
    expect(requestUrl).toContain('location=upss-uuid');
    expect(requestUrl).not.toContain('includeParentLocations');
  });

  it('does not request visits from a location outside the selected hierarchy', async () => {
    mockOpenmrsFetch.mockImplementation(async (url) => {
      const requestUrl = String(url);
      if (requestUrl.includes('/location?')) {
        return page([{ uuid: 'ward-uuid', parentLocation: { uuid: 'upss-uuid' } }, { uuid: 'casita-uuid' }]);
      }

      return page([]);
    });

    await getAllActiveVisits('upss-uuid', '2026-07-16');

    const visitUrls = mockOpenmrsFetch.mock.calls.map(([url]) => String(url)).filter((url) => url.includes('/visit?'));
    expect(visitUrls).toHaveLength(2);
    expect(visitUrls.some((url) => url.includes('location=upss-uuid'))).toBe(true);
    expect(visitUrls.some((url) => url.includes('location=ward-uuid'))).toBe(true);
    expect(visitUrls.some((url) => url.includes('location=casita-uuid'))).toBe(false);
  });
});

it('keeps the selected location and date on later pages, advancing by the actual page length', async () => {
  mockOpenmrsFetch
    .mockResolvedValueOnce(page([]))
    .mockResolvedValueOnce(page([{ uuid: 'first' }], true))
    .mockResolvedValueOnce(page([{ uuid: 'second' }]));

  const visits = await getAllActiveVisits('upss', '2026-07-16');

  expect(visits.map((visit) => visit.uuid)).toEqual(['first', 'second']);
  const params = new URL(String(mockOpenmrsFetch.mock.calls[2]?.[0]), 'https://example.invalid').searchParams;
  expect(params.get('location')).toBe('upss');
  expect(params.get('startIndex')).toBe('1');
  expect(params.getAll('startIndex')).toHaveLength(1);
  expect(params.get('limit')).toBe('100');
  expect(params.get('fromStartDate')).toBe('2026-07-16');
  expect(params.get('includeInactive')).toBe('false');
  for (const [, options] of mockOpenmrsFetch.mock.calls) {
    expect(options?.cache).toBe('no-store');
  }
});

it('rejects a stalled search instead of returning an incomplete visit count', async () => {
  const repeated = page([{ uuid: 'only-visit' }], true);
  mockOpenmrsFetch.mockResolvedValueOnce(page([])).mockResolvedValueOnce(repeated).mockResolvedValueOnce(repeated);
  await expect(getAllActiveVisits('upss', '2026-07-16')).rejects.toThrow('pagination did not advance');
  expect(mockOpenmrsFetch).toHaveBeenCalledTimes(3);
});

it('counts unique patients today and drops the previous number when switching locations', async () => {
  const today = dayjs().hour(12).toISOString();
  const yesterday = dayjs().subtract(1, 'day').hour(12).toISOString();
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(SWRConfig, { value: { provider: () => new Map(), shouldRetryOnError: false } }, children);
  mockOpenmrsFetch
    .mockResolvedValueOnce(page([]))
    .mockResolvedValueOnce(page([{ uuid: 'first', patient: { uuid: 'a' }, startDatetime: today }], true))
    .mockResolvedValueOnce(
      page([
        { uuid: 'another', patient: { uuid: 'a' }, startDatetime: today },
        { uuid: 'second', patient: { uuid: 'b' }, startDatetime: today },
        { uuid: 'earlier', patient: { uuid: 'c' }, startDatetime: yesterday },
        { uuid: 'undated', patient: { uuid: 'd' } },
      ]),
    )
    .mockResolvedValueOnce(page([]))
    .mockResolvedValueOnce(page([{ uuid: 'partial', patient: { uuid: 'e' }, startDatetime: today }], true))
    .mockRejectedValueOnce(new Error('Offline'))
    .mockResolvedValueOnce(page([]))
    .mockResolvedValueOnce(page([]));

  const { result, rerender } = renderHook((location) => useActiveVisits(location), { initialProps: 'ward-a', wrapper });
  expect(result.current.activeVisitsCount).toBeUndefined();
  await waitFor(() => expect(result.current.activeVisitsCount).toBe(2));
  rerender('ward-b');
  expect(result.current.activeVisitsCount).toBeUndefined();
  await waitFor(() => expect(result.current.error).toBeDefined());
  expect(result.current.activeVisitsCount).toBeUndefined();
  rerender('ward-c');
  await waitFor(() => expect(result.current.activeVisitsCount).toBe(0));
  expect(result.current.error).toBeUndefined();
});
