import { type FetchResponse, openmrsFetch, restBaseUrl } from '@openmrs/esm-framework';
import { deburr } from 'lodash-es';
import { useCallback, useState } from 'react';
import useSWR, { type SWRConfiguration } from 'swr';
import { type ResourceFilterCriteria, toQueryParams } from '../../api/api';
import { type PageableResult } from '../../api/types/PageableResult';

export interface ListPagination {
  currentPage: number;
  goTo: (page: number) => void;
  pageSize: number;
  setPageSize: (pageSize: number) => void;
  totalItems: number;
}

export interface ListData<Row> {
  error?: unknown;
  /** While it is true, the rows are the ones of the previous page or search. */
  isLoading: boolean;
  onRefresh: () => void;
  pagination: ListPagination;
  /** Undefined until the first answer. */
  rows?: Array<Row>;
}

/** The page in sight. Another search or filter starts again at the first one. */
function usePage(filterKey: string) {
  const [pageSize, setPageSize] = useState(10);
  const [chosen, setChosen] = useState({ filterKey, page: 1 });
  if (chosen.filterKey !== filterKey) {
    // The page is forgotten at once, or it would come back with the previous search.
    setChosen({ filterKey, page: 1 });
  }
  const goTo = useCallback((page: number) => setChosen({ filterKey, page }), [filterKey]);

  return { currentPage: chosen.filterKey === filterKey ? chosen.page : 1, goTo, pageSize, setPageSize };
}

/** A list of the inventory module, one page at a time. */
export function useServerList<Row, Filter extends ResourceFilterCriteria = ResourceFilterCriteria>(
  resource: string,
  filter: Filter,
  config?: SWRConfiguration<FetchResponse<PageableResult<Row>>, Error>,
): ListData<Row> {
  const page = usePage(JSON.stringify(filter));
  const query = toQueryParams({
    ...filter,
    limit: page.pageSize,
    // In this module it is the number of the page, starting at 0, and not the position of its first row.
    startIndex: page.currentPage - 1,
    totalCount: true,
  });
  const { fetcher = openmrsFetch, ...options } = config ?? {};
  const { data, error, isLoading, mutate } = useSWR<FetchResponse<PageableResult<Row>>, Error>(
    `${restBaseUrl}/stockmanagement/${resource}${query}`,
    fetcher,
    { keepPreviousData: true, ...options },
  );

  return {
    error,
    isLoading,
    onRefresh: () => mutate(),
    pagination: { ...page, totalItems: data?.data?.totalCount ?? 0 },
    rows: data?.data?.results,
  };
}

/**
 * Every row of a list of the inventory module. There `startIndex` is the number of the page and not the position of its
 * first row, so the `next` links of the answers, which add the size of the page to it, would skip most of the rows.
 */
export async function fetchEveryPage<T>(
  resource: string,
  filter: ResourceFilterCriteria & Record<string, unknown>,
  limit: number,
) {
  const fetchPage = async (startIndex: number) => {
    const query = toQueryParams({ ...filter, startIndex, limit, totalCount: true });
    const { data } = await openmrsFetch<PageableResult<T>>(`${restBaseUrl}/stockmanagement/${resource}${query}`);
    return data;
  };

  const first = await fetchPage(0);
  const pageCount = Math.ceil((first?.totalCount ?? 0) / limit);
  const others = await Promise.all(
    Array.from({ length: Math.max(pageCount - 1, 0) }, (_, index) => fetchPage(index + 1)),
  );
  return [first, ...others].flatMap((page) => page?.results ?? []);
}

/** The pages of a list that is already whole and filtered. */
export function useLocalPages<Row>(
  rows: Array<Row> | undefined,
  filterKey: string,
): Pick<ListData<Row>, 'pagination' | 'rows'> {
  const page = usePage(filterKey);
  const start = (page.currentPage - 1) * page.pageSize;

  return { pagination: { ...page, totalItems: rows?.length ?? 0 }, rows: rows?.slice(start, start + page.pageSize) };
}

const toSearchText = (text: string) => deburr(text).trim().toLowerCase();

/** Whether the texts have every word of the search, whatever its accents and capitals. */
export function matchesSearch(texts: Array<string | null | undefined>, search: string) {
  const text = toSearchText(texts.filter(Boolean).join(' '));
  return toSearchText(search)
    .split(/\s+/)
    .every((word) => text.includes(word));
}
