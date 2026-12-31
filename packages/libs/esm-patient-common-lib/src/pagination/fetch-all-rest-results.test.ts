import { type FetchResponse, openmrsFetch } from '@openmrs/esm-framework';
import { fetchAllRestResults } from './fetch-all-rest-results';

vi.mock('@openmrs/esm-framework', () => ({ openmrsFetch: vi.fn() }));

const fetchPage = vi.mocked(openmrsFetch);
const query = '/ws/rest/v1/visit?location=clinic&limit=3';
const page = (ids: string[], next?: string) =>
  ({
    ok: true,
    data: { results: ids.map((uuid) => ({ uuid })), links: next ? [{ rel: 'next', uri: next }] : [] },
  }) as FetchResponse<unknown>;

beforeEach(() => {
  fetchPage.mockReset();
});

it('uses the server offset across filtered pages and counts each UUID once', async () => {
  fetchPage
    .mockResolvedValueOnce(page(['a'], '/visit?startIndex=3&location=elsewhere'))
    .mockResolvedValueOnce(page(['a', 'b'], '/visit?startIndex=6'))
    .mockResolvedValueOnce(page(['c']));

  await expect(fetchAllRestResults(query)).resolves.toEqual([{ uuid: 'a' }, { uuid: 'b' }, { uuid: 'c' }]);
  expect(fetchPage.mock.calls.map(([url]) => url)).toEqual([query, query + '&startIndex=3', query + '&startIndex=6']);
});

it('continues through a fully filtered page only with an advancing server offset', async () => {
  fetchPage.mockResolvedValueOnce(page([], '/visit?startIndex=3')).mockResolvedValueOnce(page(['visible']));
  await expect(fetchAllRestResults(query)).resolves.toEqual([{ uuid: 'visible' }]);
  expect(fetchPage).toHaveBeenNthCalledWith(2, query + '&startIndex=3');
});

it('stops if an empty page points back to itself', async () => {
  fetchPage.mockResolvedValueOnce(page([], '/visit?startIndex=0'));
  await expect(fetchAllRestResults(query)).rejects.toThrow();
  expect(fetchPage).toHaveBeenCalledTimes(1);
});

it.each(['0', '1', '2.1', '-1', '4', 'invalid', '2&startIndex=3'])(
  'rejects a misleading next offset %s',
  async (offset) => {
    fetchPage.mockResolvedValueOnce(page(['a', 'b'], '/visit?startIndex=' + offset));
    await expect(fetchAllRestResults(query)).rejects.toThrow('Invalid REST pagination offset');
    expect(fetchPage).toHaveBeenCalledTimes(1);
  },
);

it.each(['limit=-1', 'limit=0', 'limit=abc', 'startIndex=4', 'startIndex=0&startIndex=4', 'limit=1&limit=2'])(
  'will not start a partial search at %s',
  async (param) => {
    await expect(fetchAllRestResults('/ws/rest/v1/visit?' + param)).rejects.toThrow('first REST page');
    expect(fetchPage).not.toHaveBeenCalled();
  },
);
