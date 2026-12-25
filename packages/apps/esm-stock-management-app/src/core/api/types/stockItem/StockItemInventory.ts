export interface StockItemInventory {
  partyUuid: string;
  partyName: string;
  locationUuid?: string;
  stockItemUuid: string;
  stockBatchUuid: string;
  batchNumber: string;
  quantity: number;
  quantityUoM: string;
  quantityFactor: string;
  expiration: Date;
  quantityUoMUuid?: string;
}
