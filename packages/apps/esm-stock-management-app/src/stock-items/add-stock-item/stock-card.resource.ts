import { openmrsFetch, parseDate, restBaseUrl } from '@openmrs/esm-framework';
import dayjs from 'dayjs';
import { ResourceRepresentation, toQueryParams } from '../../core/api/api';
import { type PageableResult } from '../../core/api/types/PageableResult';
import { type StockItemInventory } from '../../core/api/types/stockItem/StockItemInventory';
import { type StockItemTransactionDTO } from '../../core/api/types/stockItem/StockItemTransaction';
import { fetchEveryPage } from '../../core/components/list-page/list-page.resource';
import { inventoryByBatch } from '../stock-items.resource';

/** The server keeps two decimals, and what it divides by the size of a package comes back with a few less. */
const round = (units: number) => Math.round(units * 100) / 100;

/** How many single units there are in a quantity of packages. */
export const toUnits = (quantity: number, size?: number | string | null) => round(quantity * (Number(size) || 1));

export const countUnits = (rows: Array<StockItemInventory>) =>
  round(rows.reduce((total, { quantity, quantityFactor }) => total + toUnits(quantity, quantityFactor), 0));

export interface StockCardRow {
  /** What was left in the place after the movement. */
  balance: number;
  moment: Date;
  movement: StockItemTransactionDTO;
  units: number;
}

export interface StockCard {
  closing: number;
  opening: number;
  /** The oldest movement goes first. */
  rows: Array<StockCardRow>;
}

/**
 * The movements of an item in a place with what was left after each one. The server only says what there is now, so the
 * balances come from taking away what happened later. Hence it needs every movement until now, the newest first, even
 * if the card ends before.
 */
export function buildStockCard(
  movements: Array<StockItemTransactionDTO>,
  unitsNow: number,
  lastMoment?: Date,
): StockCard {
  const rows: Array<StockCardRow> = [];
  let balance = unitsNow;
  let closing = unitsNow;

  for (const movement of movements) {
    const moment = parseDate(String(movement.dateCreated));
    const units = toUnits(movement.quantity, movement.packagingUomFactor);
    const before = round(balance - units);
    if (lastMoment && moment > lastMoment) {
      closing = before;
    } else {
      rows.unshift({ balance, moment, movement, units });
    }
    balance = before;
  }

  return { closing, opening: balance, rows };
}

/** The stock card of an item in a place, between two days or since its first movement. */
export async function fetchStockCard(stockItemUuid: string, partyUuid: string, days: [Date, Date] | null) {
  const inventoryQuery = toQueryParams({ ...inventoryByBatch(stockItemUuid), partyUuid });
  const [movements, { data: inventory }] = await Promise.all([
    fetchEveryPage<StockItemTransactionDTO>(
      'stockitemtransaction',
      {
        dateMin: days && dayjs(days[0]).startOf('day').toISOString(),
        partyUuid,
        stockItemUuid,
        v: ResourceRepresentation.Default,
      },
      500,
    ),
    openmrsFetch<PageableResult<StockItemInventory>>(
      `${restBaseUrl}/stockmanagement/stockiteminventory${inventoryQuery}`,
    ),
  ]);

  return buildStockCard(
    movements,
    countUnits(inventory?.results ?? []),
    days ? dayjs(days[1]).endOf('day').toDate() : undefined,
  );
}
