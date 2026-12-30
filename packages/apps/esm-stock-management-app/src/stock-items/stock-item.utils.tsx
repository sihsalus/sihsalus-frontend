import { type TFunction } from 'i18next';
import { type StockItemDTO } from '../core/api/types/stockItem/StockItem';
import { type StockItemTransactionDTO } from '../core/api/types/stockItem/StockItemTransaction';
import { openStockForm } from '../core/utils/open-form';
import { translateStockLocation, translateStockOperationType } from '../core/utils/translationUtils';

/** The exact product or supply, which is what tells two items apart. The common name is typed by each facility. */
export function getItemName(item: Pick<StockItemDTO, 'commonName' | 'conceptName' | 'drugName'>) {
  return item.drugName || item.conceptName || item.commonName || '';
}

/** Opens what is known about an item, or the form of a new one. */
export const openStockItem = (t: TFunction, stockItem?: StockItemDTO) =>
  openStockForm('stock-item-form-workspace', {
    stockItemUuid: stockItem?.uuid,
    workspaceTitle: stockItem ? getItemName(stockItem) : t('addStockItem', 'Add stock item'),
  });

/** What a movement was: an operation, or a delivery to a patient. */
export const getMovementName = (
  t: TFunction,
  {
    isPatientTransaction,
    stockOperationTypeName,
  }: Pick<StockItemTransactionDTO, 'isPatientTransaction' | 'stockOperationTypeName'>,
) =>
  isPatientTransaction
    ? t('patientDispense', 'Delivery to a patient')
    : translateStockOperationType(t, stockOperationTypeName);

/** Where what came in was before, or where what went out went to. */
export function getOtherPlace(
  t: TFunction,
  {
    operationDestinationPartyName,
    operationSourcePartyName,
    partyName,
    quantity,
  }: Pick<
    StockItemTransactionDTO,
    'operationDestinationPartyName' | 'operationSourcePartyName' | 'partyName' | 'quantity'
  >,
) {
  const otherPlace = quantity > 0 ? operationSourcePartyName : operationDestinationPartyName;
  if (!otherPlace || otherPlace === partyName) {
    return null;
  }
  const options = { interpolation: { escapeValue: false }, place: translateStockLocation(t, otherPlace) };
  return quantity > 0 ? t('fromPlace', 'From {{place}}', options) : t('toPlace', 'To {{place}}', options);
}
