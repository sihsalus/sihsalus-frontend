import { type FetchResponse, openmrsFetch } from '@openmrs/esm-framework';
import { fetchAllOrders } from './fetchAllOrders';

vi.mock('@openmrs/esm-framework', () => ({ openmrsFetch: vi.fn() }));

const mockOpenmrsFetch = vi.mocked(openmrsFetch);
const url = '/ws/rest/v1/order?orderTypes=order-type&v=custom:(uuid,concept:(uuid))&limit=100';
const page = Array.from({ length: 100 }, (_, index) => ({ uuid: `order-${index}` }));
const response = (results: Array<{ uuid: string }>, hasNext = false) =>
  ({ data: { results, links: hasNext ? [{ rel: 'next' }] : [] }, ok: true, status: 200 }) as FetchResponse<unknown>;

beforeEach(() => {
  mockOpenmrsFetch.mockReset();
});

it('includes the orders after the first page', async () => {
  mockOpenmrsFetch.mockResolvedValueOnce(response(page, true)).mockResolvedValueOnce(response([{ uuid: 'order-100' }]));

  const orders = await fetchAllOrders(url);

  expect(orders).toHaveLength(101);
  expect(orders.at(-1)).toEqual({ uuid: 'order-100' });
  expect(mockOpenmrsFetch).toHaveBeenNthCalledWith(1, url);
  expect(mockOpenmrsFetch).toHaveBeenNthCalledWith(2, `${url}&startIndex=100`);
});

it('asks for another page when a full one does not say whether more orders exist', async () => {
  mockOpenmrsFetch.mockResolvedValueOnce(response(page)).mockResolvedValueOnce(response([]));

  await expect(fetchAllOrders(url)).resolves.toHaveLength(100);
  expect(mockOpenmrsFetch).toHaveBeenCalledTimes(2);
});

it.each([
  ['a full page', page, true],
  ['a short page', page.slice(0, 5), false],
])('does not accept %s repeated as a complete result', async (_, repeated, hasNext) => {
  mockOpenmrsFetch.mockResolvedValueOnce(response(page, true)).mockResolvedValueOnce(response(repeated, hasNext));

  await expect(fetchAllOrders(url)).rejects.toThrow('pagination did not advance');
});

it('rejects the entire result when a later page fails', async () => {
  mockOpenmrsFetch.mockResolvedValueOnce(response(page, true)).mockRejectedValueOnce(new Error('Network error'));

  await expect(fetchAllOrders(url)).rejects.toThrow('Network error');
});

it('rejects a page with a next link and no rows', async () => {
  mockOpenmrsFetch.mockResolvedValueOnce(response([], true));
  await expect(fetchAllOrders(url)).rejects.toThrow('pagination did not advance');
  expect(mockOpenmrsFetch).toHaveBeenCalledTimes(1);
});

it('rejects an unidentified row instead of collapsing it with another result', async () => {
  mockOpenmrsFetch.mockResolvedValueOnce(response([{ uuid: ' ' }]));
  await expect(fetchAllOrders(url)).rejects.toThrow('Missing UUID');
});
