import { openmrsFetch } from '@openmrs/esm-framework';

/**
 * Reads every page of an order search. A worklist that reads only the first page hides the
 * remaining orders without a warning. The `limit` of the URL is the size of each page.
 */
export async function fetchAllOrders<T extends { uuid: string }>(url: string): Promise<Array<T>> {
  const pageSize = Number(new URLSearchParams(url.split('?')[1]).get('limit')) || Number.POSITIVE_INFINITY;
  const orders = new Map<string, T>();
  let startIndex = 0;

  for (;;) {
    const pageUrl = startIndex ? `${url}&startIndex=${startIndex}` : url;
    const response = await openmrsFetch<{ results: Array<T>; links?: Array<{ rel: string }> }>(pageUrl);
    if (!response.ok || !Array.isArray(response.data?.results)) {
      throw new Error('Could not load the complete order list');
    }

    const page = response.data.results;
    const previousSize = orders.size;
    for (const order of page) {
      orders.set(order.uuid, order);
    }

    const hasNext = response.data.links?.some((link) => link.rel === 'next');
    if ((startIndex > 0 && page.length > 0 && orders.size === previousSize) || (hasNext && page.length === 0)) {
      throw new Error('Order pagination did not advance');
    }
    if (!hasNext && page.length < pageSize) {
      return [...orders.values()];
    }
    startIndex += page.length;
  }
}
