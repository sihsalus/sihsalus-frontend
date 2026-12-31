import { type FetchConfig, openmrsFetch } from '@openmrs/esm-framework';

type ReadOptions = Pick<FetchConfig, 'cache' | 'signal' | 'headers'>;

interface RestPage<T> {
  results: Array<T>;
  links?: Array<{ rel: string; uri?: string }>;
}

/**
 * OpenMRS can omit records the reader may not see. Its next offset then differs
 * from the number of returned rows. Only take the offset from a server link,
 * never its host, resource or filters.
 */
function nextOffset(uri: string | undefined, current: number, received: number, pageSize: number) {
  const offsets = new URLSearchParams(uri?.split('?')[1]).getAll('startIndex');
  if (!offsets.length) {
    if (!received) {
      throw new Error('REST pagination did not advance');
    }
    return current + received;
  }

  const offset = Number(offsets[0]);
  if (
    offsets.length !== 1 ||
    !/^\d+$/.test(offsets[0] ?? '') ||
    !Number.isSafeInteger(offset) ||
    offset <= current ||
    offset < current + received ||
    offset > current + pageSize
  ) {
    throw new Error('Invalid REST pagination offset');
  }
  return offset;
}

/** Read a UUID-based REST search from the first page, preserving the original query. */
export async function fetchAllRestResults<T extends { uuid: string }>(
  url: string,
  options?: ReadOptions,
): Promise<Array<T>> {
  const { data } = await fetchAllRestResultsWithHeaders<T>(url, options);
  return data.results;
}

/** Keep the last page's headers for consumers that rely on the server Date. */
export async function fetchAllRestResultsWithHeaders<T extends { uuid: string }>(url: string, options?: ReadOptions) {
  const [path, query] = url.split('?', 2);
  const params = new URLSearchParams(query);
  const pageSize = params.has('limit') ? Number(params.get('limit')) : Number.POSITIVE_INFINITY;
  if (
    params.getAll('limit').length > 1 ||
    params.getAll('startIndex').length > 1 ||
    (params.has('limit') && (!Number.isSafeInteger(pageSize) || pageSize < 1)) ||
    (params.has('startIndex') && params.get('startIndex') !== '0')
  ) {
    throw new Error('Expected the first REST page');
  }
  const results = new Map<string, T>();
  let startIndex = 0;
  let pageUrl = url;

  for (;;) {
    // openmrsFetch adds request headers. Do not share a mutable options object across pages.
    const response = options
      ? await openmrsFetch<RestPage<T>>(pageUrl, { ...options, method: 'GET', headers: { ...options.headers } })
      : await openmrsFetch<RestPage<T>>(pageUrl);
    if (!response.ok || !Array.isArray(response.data?.results)) {
      throw new Error('Could not load the complete result list');
    }

    const page = response.data.results;
    const previousSize = results.size;
    for (const item of page) {
      if (typeof item?.uuid !== 'string' || !item.uuid.trim()) {
        throw new Error('Missing UUID in REST results');
      }
      results.set(item.uuid, item);
    }

    const next = response.data.links?.find((link) => link.rel === 'next');
    if (page.length > 0 && results.size === previousSize) {
      throw new Error('REST pagination did not advance');
    }
    if (!next && page.length < pageSize) {
      return { data: { results: [...results.values()] }, headers: response.headers };
    }
    startIndex = nextOffset(next?.uri, startIndex, page.length, pageSize);
    if (params.has('startIndex')) {
      params.set('startIndex', String(startIndex));
      pageUrl = `${path}?${params}`;
    } else {
      pageUrl = `${url}${query ? '&' : '?'}startIndex=${startIndex}`;
    }
  }
}
