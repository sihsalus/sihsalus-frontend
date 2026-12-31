import { type FetchResponse, openmrsFetch } from '@openmrs/esm-framework';
import { getActiveVisitsForPatient } from './batch-change-appointment-statuses.resources';

const fetchPage = vi.mocked(openmrsFetch);
const serverTime = 'Tue, 14 Jul 2026 15:30:00 GMT';
const page = (ids: string[], next?: number) =>
  ({
    ok: true,
    headers: new Headers({ Date: next ? 'Tue, 14 Jul 2026 15:29:59 GMT' : serverTime }),
    data: {
      results: ids.map((uuid) => ({ uuid })),
      links: next ? [{ rel: 'next', uri: '/visit?startIndex=' + next + '&patient=other' }] : [],
    },
  }) as FetchResponse<unknown>;

beforeEach(() => {
  fetchPage.mockReset();
});

it('checks every patient page on the network and preserves the server date used for checkout', async () => {
  const controller = new AbortController();
  fetchPage.mockResolvedValueOnce(page(['first'], 2)).mockResolvedValueOnce(page(['second']));

  const response = await getActiveVisitsForPatient('synthetic', controller, 'custom:(uuid)');

  expect(response.data.results.map((visit) => visit.uuid)).toEqual(['first', 'second']);
  expect(response.headers.get('Date')).toBe(serverTime);
  expect(fetchPage).toHaveBeenCalledTimes(2);
  expect(fetchPage.mock.calls[0]?.[1]).not.toBe(fetchPage.mock.calls[1]?.[1]);
  for (const [url, options] of fetchPage.mock.calls) {
    const params = new URL(String(url), 'https://example.invalid').searchParams;
    expect(params.get('patient')).toBe('synthetic');
    expect(params.get('includeInactive')).toBe('false');
    expect(params.get('limit')).toBe('2');
    expect(params.get('v')).toBe('custom:(uuid)');
    expect(options?.cache).toBe('no-store');
    expect(options?.method).toBe('GET');
    expect(options?.signal).toBe(controller.signal);
  }
});

it('cannot infer closure from an incomplete patient visit response', async () => {
  fetchPage
    .mockResolvedValueOnce(page(['first'], 100))
    .mockResolvedValueOnce({ ok: true, data: {} } as FetchResponse<unknown>);
  await expect(getActiveVisitsForPatient('synthetic', undefined, 'custom:(uuid)', '100')).rejects.toThrow();
  expect(fetchPage).toHaveBeenCalledTimes(2);
});

it('allows a confirmed empty patient lookup', async () => {
  fetchPage.mockResolvedValueOnce(page([]));
  const response = await getActiveVisitsForPatient('synthetic');
  expect(response.data.results).toEqual([]);
  expect(fetchPage.mock.calls[0]?.[1]?.cache).toBe('no-store');
});
