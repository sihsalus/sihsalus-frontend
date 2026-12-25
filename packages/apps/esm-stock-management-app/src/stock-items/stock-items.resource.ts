import { type FetchResponse, openmrsFetch, restBaseUrl } from '@openmrs/esm-framework';
import useSWR from 'swr';
import { type ResourceFilterCriteria, ResourceRepresentation, toQueryParams } from '../core/api/api';
import { type PageableResult } from '../core/api/types/PageableResult';
import {
  type InventoryGroupBy,
  LocationStockItemBatchNo,
  type StockItemDTO,
} from '../core/api/types/stockItem/StockItem';
import { type StockItemInventory } from '../core/api/types/stockItem/StockItemInventory';
import { matchesSearch } from '../core/components/list-page/list-page.resource';

export interface StockItemFilter extends ResourceFilterCriteria {
  isDrug?: string | null | undefined;
  drugUuid?: string | null;
  conceptUuid?: string | null;
}

export interface StockItemTransactionFilter extends ResourceFilterCriteria {
  stockItemUuid?: string | null;
  partyUuid?: string | null;
  stockOperationUuid?: string | null;
  includeBatchNo?: boolean | null;
  dateMin?: string | null;
  dateMax?: string | null;
  stockBatchUuid?: string | null | undefined;
}

export interface StockItemInventoryFilter extends ResourceFilterCriteria {
  stockItemUuid?: string | null;
  partyUuid?: string | null;
  locationUuid?: string | null;
  includeBatchNo?: boolean | null;
  stockBatchUuid?: string | null;
  groupBy?: InventoryGroupBy | null;
  totalBy?: InventoryGroupBy | null;
  stockOperationUuid?: string | null;
  date?: string | null;
  includeStockItemName?: 'true' | 'false' | '0' | '1';
  excludeExpired?: boolean | null;
  isPatientTransaction?: 'true' | 'false';
}

/** Every batch of an item with what is left of it in each place, expired ones included. */
export function inventoryByBatch(stockItemUuid: string): StockItemInventoryFilter {
  return {
    v: ResourceRepresentation.Default,
    stockItemUuid,
    groupBy: LocationStockItemBatchNo,
    excludeExpired: false,
  };
}

export interface StockInventoryResult extends PageableResult<StockItemInventory> {
  total: StockItemInventory[];
}

/**
 * A page of items. When none has the text of the search, the server answers with all of them instead of with none, so
 * an answer without the text in sight and as long as the whole list means that nothing was found.
 */
export async function fetchStockItems(url: string): Promise<FetchResponse<PageableResult<StockItemDTO>>> {
  const answer = await openmrsFetch<PageableResult<StockItemDTO>>(url);
  const [address, query] = url.split('?');
  const filter = new URLSearchParams(query);
  const search = filter.get('q');
  const { results = [], totalCount } = answer.data ?? {};

  if (
    !search ||
    !results.length ||
    results.some(({ acronym, commonName, conceptName, drugName }) =>
      matchesSearch([drugName, conceptName, commonName, acronym], search),
    )
  ) {
    return answer;
  }

  // It may still have been found by another name of its drug or concept.
  filter.delete('q');
  filter.set('v', 'ref');
  filter.set('limit', '1');
  filter.set('startIndex', '0');
  const everyItem = await openmrsFetch<PageableResult<StockItemDTO>>(`${address}?${filter}`);
  if (everyItem.data?.totalCount === totalCount) {
    answer.data = { ...answer.data, results: [], totalCount: 0 };
  }
  return answer;
}

const itemsPerSearch = 10;
const noItems: Array<StockItemDTO> = [];

/** The items whose name has the text, with the units in which each one is moved. */
export function useItemSearch(search: string) {
  const { data, error, isLoading } = useSWR<FetchResponse<PageableResult<StockItemDTO>>, Error>(
    search
      ? `${restBaseUrl}/stockmanagement/stockitem${toQueryParams({
          v: ResourceRepresentation.Full,
          limit: itemsPerSearch,
          q: search,
          startIndex: 0,
          totalCount: true,
        })}`
      : null,
    fetchStockItems,
    { keepPreviousData: true },
  );
  const items = (search && data?.data?.results) || noItems;

  return {
    hasFailed: Boolean(error),
    hasMore: items.length > 0 && Number(data?.data?.totalCount ?? 0) > items.length,
    items,
    /** Whether the search has answered, even if it found nothing. */
    isReady: Boolean(search && data && !isLoading),
  };
}

// getStockItemInventory
export function useStockItemInventory(filter: StockItemInventoryFilter) {
  const apiUrl = `${restBaseUrl}/stockmanagement/stockiteminventory${toQueryParams(filter)}`;
  const { data, error, isLoading, mutate } = useSWR<
    {
      data: StockInventoryResult;
    },
    Error
  >(apiUrl, openmrsFetch);

  return {
    items: data?.data || <StockInventoryResult>{},
    isLoading,
    error,
    mutate,
  };
}
