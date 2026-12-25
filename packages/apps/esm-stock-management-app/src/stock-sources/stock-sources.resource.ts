import { openmrsFetch, restBaseUrl } from '@openmrs/esm-framework';
import useSWR from 'swr';
import { type ResourceFilterCriteria, toQueryParams } from '../core/api/api';
import { type PageableResult } from '../core/api/types/PageableResult';
import { type StockSource } from '../core/api/types/stockOperation/StockSource';

export interface StockSourceFilter extends ResourceFilterCriteria {
  sourceTypeUuid?: string | null;
}

// getStockSources
export function useStockSources(filter: StockSourceFilter) {
  const apiUrl = `${restBaseUrl}/stockmanagement/stocksource${toQueryParams(filter)}`;

  const { data, error, isLoading, mutate } = useSWR<{ data: PageableResult<StockSource> }, Error>(
    apiUrl,
    openmrsFetch,
    {
      keepPreviousData: true,
    },
  );

  return {
    items: data?.data || <PageableResult<StockSource>>{},
    isLoading,
    error,
    mutate,
  };
}

// getStockSource
export function useStockSource(id: string) {
  const apiUrl = `${restBaseUrl}/stockmanagement/stocksource/${id}`;
  const { data, error, isLoading } = useSWR<{ data: StockSource }, Error>(apiUrl, openmrsFetch);
  return {
    items: data.data ? data.data : [],
    isLoading,
    error,
  };
}

// deleteStockSources
export function deleteStockSource(ids: string[]) {
  let otherIds = ids.reduce((p, c, i) => {
    if (i === 0) return p;
    p += (p.length > 0 ? ',' : '') + encodeURIComponent(c);
    return p;
  }, '');
  if (otherIds.length > 0) {
    otherIds = '?ids=' + otherIds;
  }
  const apiUrl = `${restBaseUrl}/stockmanagement/stocksource/${ids[0]}${otherIds}`;
  const abortController = new AbortController();
  return openmrsFetch(apiUrl, {
    method: 'DELETE',
    headers: {
      'Content-Type': 'application/json',
    },
    signal: abortController.signal,
  });
}

interface StockSourcePayload {
  /** Cannot be missing: the server keeps an empty text when there is none. */
  acronym: string;
  name: string;
  /** The uuid of its concept. */
  sourceType: string;
}

/** Changes the source with that uuid, or registers a new one. */
export const saveStockSource = (source: StockSourcePayload, uuid?: string) =>
  openmrsFetch(`${restBaseUrl}/stockmanagement/stocksource${uuid ? `/${uuid}` : ''}`, {
    body: source,
    headers: { 'Content-Type': 'application/json' },
    method: 'POST',
  });
