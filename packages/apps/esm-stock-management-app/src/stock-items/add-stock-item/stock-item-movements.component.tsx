import { Button } from '@carbon/react';
import { Printer } from '@carbon/react/icons';
import {
  formatDate,
  formatTime,
  isDesktop,
  parseDate,
  showModal,
  useConfig,
  useLayoutType,
} from '@openmrs/esm-framework';
import dayjs from 'dayjs';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type ConfigObject } from '../../config-schema';
import { ResourceRepresentation } from '../../core/api/api';
import { type StockItemTransactionDTO } from '../../core/api/types/stockItem/StockItemTransaction';
import { type FieldOption } from '../../core/components/form-fields/form-fields.component';
import { ListDateFilter } from '../../core/components/list-page/list-date-filter.component';
import { ListFilter } from '../../core/components/list-page/list-filter.component';
import { ListPage, RowNote } from '../../core/components/list-page/list-page.component';
import { useServerList } from '../../core/components/list-page/list-page.resource';
import { StockScopeNotice } from '../../core/components/stock-notice/stock-notice.component';
import { formatExpiration, isExpired } from '../../core/utils/expiration';
import { formatQuantity } from '../../core/utils/format-quantity';
import { translateStockLocation } from '../../core/utils/translationUtils';
import { useOptionNames, useParties, useStockPrivileges } from '../../stock-lookups/stock-lookups.resource';
import StockOperationNumber from '../../stock-operations/stock-operation-number.component';
import { getItemName, getMovementName, getOtherPlace } from '../stock-item.utils';
import { type StockItemTransactionFilter } from '../stock-items.resource';
import { type StockCardModalProps } from './stock-card.modal';
import { type SavedItem } from './stock-item-form.resource';

const anyMovement = { days: null as [Date, Date] | null, partyUuid: '' };

/** The places whose movements the signed-in person can see. */
function useOwnPlaces(): Array<FieldOption> {
  const { t } = useTranslation();
  const { items } = useParties();
  const { privileges = [] } = useStockPrivileges();
  const ownUuids = new Set(privileges.map(({ partyUuid }) => partyUuid));

  return (items.results ?? [])
    .filter(({ uuid }) => ownUuids.has(uuid))
    .map(({ name, uuid }) => ({ label: translateStockLocation(t, name), value: uuid }));
}

/** Everything that came in or went out of an item, the latest first, with the card that is printed from it. */
export const StockItemMovements: React.FC<{ saved: SavedItem }> = ({ saved: { item } }) => {
  const { t } = useTranslation();
  const { enablePrintButton } = useConfig<ConfigObject>();
  const getOptionName = useOptionNames();
  const places = useOwnPlaces();
  const size = isDesktop(useLayoutType()) ? 'md' : 'lg';
  const [{ days, partyUuid }, setFilters] = useState(anyMovement);
  const changeFilters = (changes: Partial<typeof anyMovement>) => setFilters((current) => ({ ...current, ...changes }));
  const movements = useServerList<StockItemTransactionDTO, StockItemTransactionFilter>('stockitemtransaction', {
    dateMax: days && dayjs(days[1]).endOf('day').toISOString(),
    dateMin: days && dayjs(days[0]).startOf('day').toISOString(),
    partyUuid,
    stockItemUuid: item.uuid,
    v: ResourceRepresentation.Default,
  });

  const showStockCard = () => {
    const closeModal = showModal('stock-card-modal', {
      closeModal: () => closeModal(),
      days,
      itemName: getItemName(item),
      itemUuid: item.uuid ?? '',
      partyUuid: partyUuid || places[0].value,
      places,
      size: 'lg',
      unit: getOptionName(item.dispensingUnitName),
    } satisfies StockCardModalProps & { size: string });
  };

  return (
    <ListPage
      {...movements}
      actions={
        enablePrintButton && places.length ? (
          <Button kind="tertiary" onClick={showStockCard} renderIcon={Printer} size={size}>
            {t('stockCard', 'Stock card')}
          </Button>
        ) : null
      }
      columns={[
        {
          header: t('date', 'Date'),
          key: 'date',
          render: ({ dateCreated }) => {
            const moment = parseDate(String(dateCreated));
            return (
              <>
                {formatDate(moment, { time: false })}
                <RowNote>{formatTime(moment)}</RowNote>
              </>
            );
          },
          text: 'short',
        },
        {
          header: t('movement', 'Movement'),
          key: 'movement',
          render: (movement) => (
            <>
              {getMovementName(t, movement)}
              {movement.stockOperationUuid ? (
                <div>
                  <StockOperationNumber number={movement.stockOperationNumber} uuid={movement.stockOperationUuid} />
                </div>
              ) : null}
            </>
          ),
        },
        {
          header: t('quantity', 'Quantity'),
          key: 'quantity',
          render: ({ packagingUomName, quantity }) =>
            `${quantity > 0 ? '+' : ''}${formatQuantity(quantity, getOptionName(packagingUomName))}`,
          text: 'short',
        },
        {
          header: t('stockPlace', 'Place'),
          key: 'place',
          render: (movement) => {
            const otherPlace = getOtherPlace(t, movement);
            return (
              <>
                {translateStockLocation(t, movement.partyName)}
                {otherPlace ? <RowNote>{otherPlace}</RowNote> : null}
              </>
            );
          },
          text: 'long',
        },
        {
          header: t('batchToMove', 'Batch'),
          key: 'batch',
          render: ({ expiration, stockBatchNo }) => {
            const date = formatExpiration(expiration);
            return (
              <>
                {stockBatchNo}
                {date ? (
                  <RowNote>
                    {isExpired(expiration)
                      ? t('expiredOn', 'Expired on {{date}}', { date })
                      : t('expiresOn', 'Expires on {{date}}', { date })}
                  </RowNote>
                ) : null}
              </>
            );
          },
        },
      ]}
      emptyText={t('noMovements', 'This item has no movements yet.')}
      filters={
        <>
          {places.length > 1 ? (
            <ListFilter
              label={t('stockPlace', 'Place')}
              onChange={(value) => changeFilters({ partyUuid: value })}
              options={places}
              value={partyUuid}
            />
          ) : null}
          <ListDateFilter label={t('date', 'Date')} onChange={(value) => changeFilters({ days: value })} />
        </>
      }
      isFiltered={Boolean(days || partyUuid)}
      notice={<StockScopeNotice />}
      onClear={() => setFilters(anyMovement)}
      title={t('movements', 'Movements')}
    />
  );
};
