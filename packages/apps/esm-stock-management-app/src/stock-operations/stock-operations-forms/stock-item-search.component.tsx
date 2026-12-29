import { Search } from '@carbon/react';
import { Add } from '@carbon/react/icons';
import { useDebounce } from '@openmrs/esm-framework';
import React, { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type StockItemDTO } from '../../core/api/types/stockItem/StockItem';
import { getItemName } from '../../stock-items/stock-item.utils';
import { useItemSearch } from '../../stock-items/stock-items.resource';
import styles from './stock-operation-form.scss';

const getOtherName = (item: StockItemDTO) =>
  item.commonName && item.commonName !== getItemName(item) ? item.commonName : null;

interface StockItemSearchProps {
  invalidText?: string;
  onChoose: (item: StockItemDTO) => void;
}

/** Finds an item of the inventory by its name and adds it to the operation. */
export const StockItemSearch = React.forwardRef<HTMLInputElement, StockItemSearchProps>(function StockItemSearch(
  { invalidText, onChoose },
  ref,
) {
  const { t } = useTranslation();
  const messageId = useId();
  const [text, setText] = useState('');
  const { hasFailed, hasMore, isReady, items } = useItemSearch(useDebounce(text.trim()));
  const label = t('searchItemToAdd', 'Search for an item to add it');

  const getNotice = () => {
    if (hasFailed) {
      return t('itemsNotLoaded', 'The items could not be loaded.');
    }
    if (isReady && items.length === 0) {
      return t('noItemsFound', 'No item has that name.');
    }
    return hasMore ? t('moreItemsFound', 'There are more items. Type more of the name to find them.') : null;
  };

  return (
    <div className={styles.search}>
      <Search
        aria-describedby={invalidText ? messageId : undefined}
        aria-invalid={Boolean(invalidText)}
        closeButtonLabelText={t('clearSearch', 'Clear search input')}
        labelText={label}
        onChange={(event) => setText(event.target.value)}
        placeholder={label}
        ref={ref}
        size="lg"
        value={text}
      />
      {invalidText ? (
        <p className={styles.invalid} id={messageId}>
          {invalidText}
        </p>
      ) : null}
      {items.length ? (
        <ul aria-label={t('itemsFound', 'Items found')} className={styles.results}>
          {items.map((item) => (
            <li key={item.uuid}>
              {item.packagingUnits?.length ? (
                <button
                  onClick={() => {
                    setText('');
                    onChoose(item);
                  }}
                  type="button"
                >
                  <Add aria-hidden="true" size={16} />
                  <span>
                    {getItemName(item)}
                    <small>{getOtherName(item)}</small>
                  </span>
                </button>
              ) : (
                <p>
                  {getItemName(item)}
                  <small>
                    {t('itemWithoutUnits', 'It has no packaging units yet. Add them on the Stock items page.')}
                  </small>
                </p>
              )}
            </li>
          ))}
        </ul>
      ) : null}
      <output className={styles.notice}>{getNotice()}</output>
    </div>
  );
});
