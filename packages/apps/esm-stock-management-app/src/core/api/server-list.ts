import { type FetchResponse, openmrsFetch, restBaseUrl } from '@openmrs/esm-framework';
import { type ListData, useListPagination } from '@openmrs/esm-patient-common-lib';
import useSWR, { type SWRConfiguration } from 'swr';
import { type ResourceFilterCriteria, toQueryParams } from './api';
import { type PageableResult } from './types/PageableResult';

/** A list of the inventory module, one page at a time. */
export function useServerList<Row, Filter extends ResourceFilterCriteria = ResourceFilterCriteria>(
  resource: string,
  filter: Filter,
  config?: SWRConfiguration<FetchResponse<PageableResult<Row>>, Error>,
): ListData<Row> {
  const page = useListPagination(JSON.stringify(filter));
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
