import { formatQuantity } from '../core/utils/format-quantity';
import { inventoryByBatch, useStockItemInventory } from '../stock-items/stock-items.resource';
import { useOptionNames } from '../stock-lookups/stock-lookups.resource';
import { type BatchInPlace } from './stock-summary.resource';

/** What is left of a batch in its place. Rows of the same item share one request. */
function RequestedQuantity({ batch }: { batch: BatchInPlace }) {
  const getOptionName = useOptionNames();
  const { items } = useStockItemInventory(inventoryByBatch(batch.itemUuid));
  const inventory = items.results?.find(
    ({ locationUuid, stockBatchUuid }) => stockBatchUuid === batch.batchUuid && locationUuid === batch.placeUuid,
  );

  return inventory ? <span>{formatQuantity(inventory.quantity, getOptionName(inventory.quantityUoM))}</span> : null;
}

export function StockQuantity({ batch }: { batch: BatchInPlace }) {
  const getOptionName = useOptionNames();

  return batch.quantity === undefined ? (
    <RequestedQuantity batch={batch} />
  ) : (
    <span>{formatQuantity(batch.quantity, getOptionName(batch.quantityUoM))}</span>
  );
}
