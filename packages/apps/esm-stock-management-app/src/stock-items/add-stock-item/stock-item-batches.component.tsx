import { Tag } from '@carbon/react';
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ListFilter } from '../../core/components/list-page/list-filter.component';
import { ListPage, RowNote } from '../../core/components/list-page/list-page.component';
import { useLocalPages } from '../../core/components/list-page/list-page.resource';
import { StockNotice, StockScopeNotice } from '../../core/components/stock-notice/stock-notice.component';
import { formatExpiration, isExpired, parseExpiration } from '../../core/utils/expiration';
import { formatQuantity } from '../../core/utils/format-quantity';
import { translateStockLocation } from '../../core/utils/translationUtils';
import { useOptionNames } from '../../stock-lookups/stock-lookups.resource';
import { inventoryByBatch, useStockItemInventory } from '../stock-items.resource';
import { countUnits, toUnits } from './stock-card.resource';
import { type SavedItem } from './stock-item-form.resource';

/** A batch without a date never expires, so it goes after all the others. */
const getOrder = (expiration: Date) => Number(parseExpiration(expiration) ?? Number.POSITIVE_INFINITY);

/** What there is of an item in each place of the person, batch by batch, and where there is less than there has to be. */
export const StockItemBatches: React.FC<{ saved: SavedItem }> = ({ saved: { item, minimums, units } }) => {
  const { t } = useTranslation();
  const getOptionName = useOptionNames();
  const [placeUuid, setPlaceUuid] = useState('');
  const { error, isLoading, items, mutate } = useStockItemInventory(inventoryByBatch(item.uuid ?? ''));
  const stock = useMemo(
    () =>
      items.results
        ?.filter(({ quantity }) => quantity !== 0)
        .map((row) => ({ ...row, uuid: `${row.stockBatchUuid}-${row.partyUuid}` }))
        .sort((first, second) => getOrder(first.expiration) - getOrder(second.expiration)),
    [items.results],
  );
  const pages = useLocalPages(
    stock?.filter(({ partyUuid }) => !placeUuid || partyUuid === placeUuid),
    placeUuid,
  );

  const formatUnits = (quantity: number) => formatQuantity(quantity, getOptionName(item.dispensingUnitName));
  const usable = stock?.filter(({ expiration }) => !isExpired(expiration)) ?? [];
  const expired = stock?.filter(({ expiration }) => isExpired(expiration)) ?? [];
  const places = new Map(stock?.map(({ partyName, partyUuid }) => [partyUuid, translateStockLocation(t, partyName)]));

  const shortages = minimums.flatMap(
    ({ enabled, locationName, locationUuid, quantity, stockItemPackagingUOMUuid, uuid }) => {
      const unit = units.find((candidate) => candidate.uuid === stockItemPackagingUOMUuid);
      // A minimum in a package that the item no longer has does not say how much it is.
      if (!enabled || !unit) {
        return [];
      }
      const minimum = toUnits(quantity ?? 0, unit.factor);
      const left = countUnits(usable.filter((row) => row.locationUuid === locationUuid));
      return left < minimum ? [{ left, minimum, place: translateStockLocation(t, locationName), uuid }] : [];
    },
  );

  const texts = { interpolation: { escapeValue: false } };
  const description = [
    t('availableStock', 'Available: {{quantity}}', { ...texts, quantity: formatUnits(countUnits(usable)) }),
    expired.length
      ? t('expiredStock', 'Expired: {{quantity}}', { ...texts, quantity: formatUnits(countUnits(expired)) })
      : null,
    item.reorderLevel
      ? t('reorderLevelIs', 'Reorder level: {{quantity}}', {
          ...texts,
          quantity: formatUnits(toUnits(item.reorderLevel, item.reorderLevelUoMFactor)),
        })
      : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <ListPage
      {...pages}
      columns={[
        {
          header: t('stockPlace', 'Place'),
          key: 'place',
          render: ({ partyName }) => translateStockLocation(t, partyName),
          text: 'long',
        },
        {
          header: t('quantity', 'Quantity'),
          key: 'quantity',
          render: ({ quantity, quantityFactor, quantityUoM }) => (
            <>
              {formatQuantity(quantity, getOptionName(quantityUoM))}
              {Number(quantityFactor || 1) === 1 ? null : (
                <RowNote>{formatUnits(toUnits(quantity, quantityFactor))}</RowNote>
              )}
            </>
          ),
          text: 'short',
        },
        {
          header: t('batchToMove', 'Batch'),
          key: 'batch',
          render: ({ batchNumber }) => batchNumber,
        },
        {
          header: t('expiry', 'Expiry'),
          key: 'expiry',
          render: ({ expiration }) => (
            <>
              {formatExpiration(expiration)}{' '}
              {isExpired(expiration) ? (
                <Tag size="sm" type="red">
                  {t('expired', 'Expired')}
                </Tag>
              ) : null}
            </>
          ),
        },
      ]}
      description={stock ? description : undefined}
      emptyText={t('noStockOfItem', 'There is none of this item in your places.')}
      error={error}
      filters={
        places.size > 1 ? (
          <ListFilter
            label={t('stockPlace', 'Place')}
            onChange={setPlaceUuid}
            options={[...places].map(([value, label]) => ({ label, value }))}
            value={placeUuid}
          />
        ) : null
      }
      isFiltered={Boolean(placeUuid)}
      isLoading={isLoading}
      notice={
        <>
          <StockScopeNotice />
          {stock
            ? shortages.map(({ left, minimum, place, uuid }) => (
                <StockNotice
                  key={uuid}
                  subtitle={t('leftAndMinimum', 'Left: {{left}}. Minimum: {{minimum}}.', {
                    ...texts,
                    left: formatUnits(left),
                    minimum: formatUnits(minimum),
                  })}
                  title={t('belowMinimum', '{{place}} has less than its minimum', { ...texts, place })}
                />
              ))
            : null}
        </>
      }
      onClear={() => setPlaceUuid('')}
      onRefresh={() => mutate()}
      title={t('stockOnHand', 'Stock')}
    />
  );
};
