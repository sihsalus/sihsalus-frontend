import { getLocale, openmrsFetch, restBaseUrl } from '@openmrs/esm-framework';
import dayjs from 'dayjs';
import { chunk, uniq } from 'lodash-es';
import useSWR from 'swr';
import { ResourceRepresentation, toQueryParams } from '../core/api/api';
import { type PageableResult } from '../core/api/types/PageableResult';
import { type StockBatchDTO } from '../core/api/types/stockItem/StockBatchDTO';
import { LocationStockItemBatchNo, type StockItemDTO } from '../core/api/types/stockItem/StockItem';
import { type StockItemInventory } from '../core/api/types/stockItem/StockItemInventory';
import {
  pendingStockOperationStatuses,
  StockOperationStatusCompleted,
} from '../core/api/types/stockOperation/StockOperationStatus';
import { isExpired, parseExpiration } from '../core/utils/expiration';
import { getItemName } from '../stock-items/stock-item.utils';
import {
  type StockBatchFilter,
  type StockItemFilter,
  type StockItemInventoryFilter,
} from '../stock-items/stock-items.resource';
import { useOptionNames, useStockTagLocations } from '../stock-lookups/stock-lookups.resource';
import { useStockOperations } from '../stock-operations/stock-operations.resource';

export const monthsAhead = 6;
export const monthsBack = 12;

/** The inventory module creates this type of operation with a fixed UUID. */
const disposalTypeUuid = '22222222-2222-2222-2222-222222222222';

const stockUrl = `${restBaseUrl}/stockmanagement`;

/** What a place keeps of one batch. The server only gives the quantity when it is asked for one item. */
export interface BatchInPlace {
  batchNo: string;
  batchUuid: string;
  expiration: Date | null;
  itemUuid: string;
  placeName: string;
  placeUuid: string;
  quantity?: number;
  quantityUoM?: string;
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

/**
 * In this module `startIndex` is the number of the page and not the position of its first row, so the `next` links of
 * the answers, which add the size of the page to it, would skip most of the rows.
 */
export async function fetchEveryPage<T>(resource: string, filter: StockItemFilter | StockBatchFilter, limit: number) {
  const fetchPage = async (startIndex: number) => {
    const query = toQueryParams({ ...filter, startIndex, limit, totalCount: true });
    const { data } = await openmrsFetch<PageableResult<T>>(`${stockUrl}/${resource}${query}`);
    return data;
  };

  const first = await fetchPage(0);
  const pageCount = Math.ceil((first?.totalCount ?? 0) / limit);
  const others = await Promise.all(
    Array.from({ length: Math.max(pageCount - 1, 0) }, (_, index) => fetchPage(index + 1)),
  );
  return [first, ...others].flatMap((page) => page?.results ?? []);
}

const byExpiration = (first: BatchInPlace, second: BatchInPlace) =>
  Number(first.expiration) - Number(second.expiration);

async function fetchStock(places: Array<{ id?: string; name?: string }>) {
  const lastDay = dayjs().add(monthsAhead, 'month');
  const [items, batchesByPlace] = await Promise.all([
    fetchEveryPage<StockItemDTO>('stockitem', { v: ResourceRepresentation.Default }, 500),
    Promise.all(
      places.map(async ({ id = '', name = '' }) => {
        // With a place, the server works out the stock of each batch of the page: hence the shorter pages.
        const batches = await fetchEveryPage<StockBatchDTO>(
          'stockbatch',
          { v: ResourceRepresentation.Default, locationUuid: id, excludeEmptyStock: true, excludeExpired: true },
          100,
        );
        return batches.map(
          ({ batchNo, expiration, stockItemUuid, uuid }): BatchInPlace => ({
            batchNo,
            batchUuid: uuid,
            expiration: parseExpiration(expiration),
            itemUuid: stockItemUuid,
            placeName: name,
            placeUuid: id,
          }),
        );
      }),
    ),
  ]);

  const inStock = batchesByPlace.flat();
  const itemsInStock = new Set(inStock.map(({ itemUuid }) => itemUuid));

  return {
    expiring: inStock.filter(({ expiration }) => expiration && !dayjs(expiration).isAfter(lastDay)).sort(byExpiration),
    itemNames: new Map(items.map((item) => [item.uuid ?? '', getItemName(item)])),
    outOfStock: items
      .filter(({ uuid }) => !itemsInStock.has(uuid ?? ''))
      .sort((first, second) => getItemName(first).localeCompare(getItemName(second), getLocale())),
  };
}

/** What expires soon and what ran out, over every place that keeps stock. */
export function useStockSummary() {
  const { stockLocations, isLoading: isLoadingPlaces, error: placesError } = useStockTagLocations();
  const places = stockLocations as Array<fhir.Location>;
  const hasPlaces = places.length > 0;
  const { data, error, isLoading } = useSWR(
    hasPlaces ? ['stock-summary', ...places.map(({ id }) => id)] : null,
    () => fetchStock(places),
    { revalidateOnFocus: false },
  );

  return {
    error: placesError ?? error,
    hasNoPlaces: !hasPlaces && !isLoadingPlaces && !placesError,
    isLoading: isLoadingPlaces || isLoading,
    stock: data,
  };
}

async function fetchExpiredStock(): Promise<Array<BatchInPlace>> {
  const firstDay = dayjs().startOf('day').subtract(monthsBack, 'month');
  const batches = await fetchEveryPage<StockBatchDTO>('stockbatch', { v: ResourceRepresentation.Default }, 500);
  const expired = batches.filter(
    ({ expiration }) => isExpired(expiration) && dayjs(parseExpiration(expiration)).isAfter(firstDay),
  );
  const expiredUuids = new Set(expired.map(({ uuid }) => uuid));

  // Whether something is left of an expired batch is only answered item by item: a few at a time, to leave the
  // browser free connections for the rest of the page.
  const fetchLeftovers = async (itemUuid: string) => {
    const { data } = await openmrsFetch<PageableResult<StockItemInventory>>(
      `${stockUrl}/stockiteminventory${toQueryParams(inventoryByBatch(itemUuid))}`,
    );
    return (data?.results ?? [])
      .filter(({ quantity, stockBatchUuid }) => quantity > 0 && expiredUuids.has(stockBatchUuid))
      .map(
        (row): BatchInPlace => ({
          batchNo: row.batchNumber,
          batchUuid: row.stockBatchUuid,
          expiration: parseExpiration(row.expiration),
          // The rows of the answer do not tell which item they are about.
          itemUuid,
          placeName: row.partyName,
          placeUuid: row.partyUuid,
          quantity: row.quantity,
          quantityUoM: row.quantityUoM,
        }),
      );
  };

  const leftovers: Array<BatchInPlace> = [];
  for (const itemUuids of chunk(uniq(expired.map(({ stockItemUuid }) => stockItemUuid)), 5)) {
    leftovers.push(...(await Promise.all(itemUuids.map(fetchLeftovers))).flat());
  }
  return leftovers.sort(byExpiration);
}

/** Batches that expired in the last year and are still in some place, waiting for their disposal. */
export function useExpiredStock() {
  const { data, error, isLoading } = useSWR('stock-summary-expired', fetchExpiredStock, { revalidateOnFocus: false });
  return { error, expired: data, isLoading };
}

/** The operations that still wait for somebody, newest first. */
export function usePendingOperations(limit: number) {
  return useStockOperations({
    v: ResourceRepresentation.Default,
    status: pendingStockOperationStatuses.join(','),
    limit,
    totalCount: true,
  });
}

/** How many disposals were completed in the last year for each reason, the most frequent first. */
export function useDisposals() {
  const getOptionName = useOptionNames();
  const { items, isLoading, error } = useStockOperations({
    v: ResourceRepresentation.Default,
    operationTypeUuid: disposalTypeUuid,
    status: StockOperationStatusCompleted,
    operationDateMin: dayjs().startOf('day').subtract(monthsBack, 'month').toISOString(),
    limit: 500,
    totalCount: true,
  });

  const countByReason = new Map<string, number>();
  for (const { reasonName } of items.results) {
    const reason = getOptionName(reasonName);
    countByReason.set(reason, (countByReason.get(reason) ?? 0) + 1);
  }

  return {
    error,
    isLoading,
    reasons: [...countByReason].sort(([, first], [, second]) => second - first),
    total: items.totalCount ?? items.results.length,
  };
}
