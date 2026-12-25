import { type FetchResponse, openmrsFetch, restBaseUrl, useDebounce } from '@openmrs/esm-framework';
import { RequirePrivilege } from '@sihsalus/esm-rbac';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import useSWR from 'swr';
import { stockManagementItemsEditPrivilege } from '../constants';
import { ResourceRepresentation } from '../core/api/api';
import { type StockItemDTO } from '../core/api/types/stockItem/StockItem';
import { ListFilter } from '../core/components/list-page/list-filter.component';
import { ListPage, RowButton, RowNote } from '../core/components/list-page/list-page.component';
import { type ListData, matchesSearch, useServerList } from '../core/components/list-page/list-page.resource';
import { formatQuantity } from '../core/utils/format-quantity';
import { useOptionNames } from '../stock-lookups/stock-lookups.resource';
import AddStockItemsBulktImportActionButton from './add-bulk-stock-item/add-stock-items-bulk-import-action-button.component';
import AddStockItemActionButton from './add-stock-item/add-stock-action-button.component';
import { getItemName, launchAddOrEditStockItemWorkspace } from './stock-item.utils';
import { type StockItemCreatedEventDetail, stockItemCreatedEvent } from './stock-items.events';
import { fetchStockItems, type StockItemFilter } from './stock-items.resource';

type ItemKind = '' | 'drug' | 'other';

/** The server lists the newest items last, so the one just added goes on top of the first page. */
function useStockItemList(kind: ItemKind, q: string): ListData<StockItemDTO> {
  const list = useServerList<StockItemDTO, StockItemFilter>(
    'stockitem',
    { isDrug: kind && String(kind === 'drug'), q, v: ResourceRepresentation.Full },
    { fetcher: fetchStockItems },
  );
  const { currentPage, goTo } = list.pagination;
  const [addedUuid, setAddedUuid] = useState<string>();
  const { data } = useSWR<FetchResponse<StockItemDTO>, Error>(
    addedUuid ? `${restBaseUrl}/stockmanagement/stockitem/${addedUuid}?v=${ResourceRepresentation.Full}` : null,
    openmrsFetch,
    { keepPreviousData: true },
  );
  const added = data?.data;

  useEffect(() => {
    const showAddedItem = (event: Event) => {
      const { stockItem } = (event as CustomEvent<StockItemCreatedEventDetail>).detail;
      setAddedUuid(stockItem.uuid ?? undefined);
      goTo(1);
    };

    globalThis.addEventListener(stockItemCreatedEvent, showAddedItem);
    return () => globalThis.removeEventListener(stockItemCreatedEvent, showAddedItem);
  }, [goTo]);

  const isAddedInSight =
    added &&
    currentPage === 1 &&
    (!kind || (kind === 'drug') === Boolean(added.drugUuid)) &&
    matchesSearch([added.drugName, added.conceptName, added.commonName], q);

  return {
    ...list,
    rows: isAddedInSight && list.rows ? [added, ...list.rows.filter(({ uuid }) => uuid !== added.uuid)] : list.rows,
  };
}

const StockItems: React.FC = () => {
  const { t } = useTranslation();
  const [kind, setKind] = useState<ItemKind>('');
  const [search, setSearch] = useState('');
  const q = useDebounce(search.trim());
  const items = useStockItemList(kind, q);
  const getOptionName = useOptionNames();

  return (
    <ListPage
      {...items}
      actions={
        <RequirePrivilege hideUnauthorized privilege={stockManagementItemsEditPrivilege}>
          <AddStockItemsBulktImportActionButton />
          <AddStockItemActionButton />
        </RequirePrivilege>
      }
      columns={[
        {
          header: t('item', 'Item'),
          key: 'item',
          text: 'long',
          render: (item) => {
            const name = getItemName(item);
            return (
              <>
                <RequirePrivilege fallback={name} privilege={stockManagementItemsEditPrivilege}>
                  <RowButton onClick={() => launchAddOrEditStockItemWorkspace(t, item)}>{name}</RowButton>
                </RequirePrivilege>
                {item.commonName && item.commonName !== name ? <RowNote>{item.commonName}</RowNote> : null}
              </>
            );
          },
        },
        {
          header: t('type', 'Type'),
          key: 'type',
          render: ({ drugUuid }) => (drugUuid ? t('drug', 'Drug') : t('other', 'Other')),
        },
        {
          header: t('dispensingUnitName', 'Dispensing UoM'),
          key: 'dispensingUnit',
          render: ({ dispensingUnitName }) => getOptionName(dispensingUnitName),
        },
        {
          header: t('defaultStockOperationsUoMName', 'Bulk packaging'),
          key: 'packaging',
          render: ({ defaultStockOperationsUoMName }) => getOptionName(defaultStockOperationsUoMName),
        },
        {
          header: t('reorderLevel', 'Reorder level'),
          key: 'reorderLevel',
          render: ({ reorderLevel, reorderLevelUoMName }) =>
            reorderLevel ? formatQuantity(reorderLevel, getOptionName(reorderLevelUoMName)) : null,
        },
      ]}
      emptyText={t('noStockItemsToDisplay', 'No stock items to display')}
      filters={
        <ListFilter
          label={t('type', 'Type')}
          onChange={(value) => setKind(value as ItemKind)}
          options={[
            { label: t('drug', 'Drug'), value: 'drug' },
            { label: t('other', 'Other'), value: 'other' },
          ]}
          value={kind}
        />
      }
      isFiltered={Boolean(kind || q)}
      onClear={() => {
        setKind('');
        setSearch('');
      }}
      search={{ label: t('searchStockItems', 'Search stock items'), onChange: setSearch, value: search }}
      title={t('stockItems', 'Stock items')}
    />
  );
};

export default StockItems;
