import { formatQuantity } from '../core/utils/format-quantity';
import { useStockItemInventory } from '../stock-items/stock-items.resource';
import { type BatchInPlace, inventoryByBatch } from './stock-summary.resource';

/** What is left of a batch in its place. Rows of the same item share one request. */
function RequestedQuantity({ batch }: { batch: BatchInPlace }) {
  const { items } = useStockItemInventory(inventoryByBatch(batch.itemUuid));
  const inventory = items.results?.find(
    ({ locationUuid, stockBatchUuid }) => stockBatchUuid === batch.batchUuid && locationUuid === batch.placeUuid,
  );

  return inventory ? <span>{formatQuantity(inventory.quantity, inventory.quantityUoM)}</span> : null;
}

export function StockQuantity({ batch }: { batch: BatchInPlace }) {
  return batch.quantity === undefined ? (
    <RequestedQuantity batch={batch} />
  ) : (
    <span>{formatQuantity(batch.quantity, batch.quantityUoM)}</span>
  );
}
