import { launchWorkspace } from '@openmrs/esm-framework';
import { type TFunction } from 'i18next';
import { type StockItemDTO } from '../core/api/types/stockItem/StockItem';

/** The exact product or supply, which is what tells two items apart. The common name is typed by each facility. */
export function getItemName(item: Pick<StockItemDTO, 'commonName' | 'conceptName' | 'drugName'>) {
  return item.drugName || item.conceptName || item.commonName || '';
}

export const launchAddOrEditStockItemWorkspace = (t: TFunction, stockItem?: StockItemDTO) => {
  launchWorkspace<{ stockItem?: StockItemDTO }>('stock-item-form-workspace', {
    workspaceTitle: stockItem
      ? t('editStockItemTitle', 'Edit {{name}}', {
          name: getItemName(stockItem),
          interpolation: { escapeValue: false },
        })
      : t('addItem', 'Add stock item'),
    stockItem: stockItem ? { ...stockItem, isDrug: Boolean(stockItem.drugUuid) } : undefined,
  });
};
