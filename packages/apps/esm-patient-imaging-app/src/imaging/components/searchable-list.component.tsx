import { Search } from '@carbon/react';
import { isDesktop, useLayoutType } from '@openmrs/esm-framework';
import { Fragment, type ReactNode, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { imagingPageSize } from '../constants';
import styles from './imaging-table.scss';

interface SearchableListProps<Item> {
  items: Array<Item>;
  /** Everything that the user can search an item by. */
  getText: (item: Item) => string;
  label: string;
  noMatchesText: string;
  children: (matchingItems: Array<Item>) => ReactNode;
}

/** Offers a search only when the items do not fit on one page. */
export default function SearchableList<Item>({
  items,
  getText,
  label,
  noMatchesText,
  children,
}: SearchableListProps<Item>) {
  const { t } = useTranslation();
  const size = isDesktop(useLayoutType()) ? 'sm' : 'lg';
  const [searchText, setSearchText] = useState('');
  const isSearchable = items.length > imagingPageSize;
  // A search that can no longer be seen must not keep hiding items.
  const search = isSearchable ? searchText : '';

  const matchingItems = useMemo(() => {
    const words = toSearchText(search).split(' ').filter(Boolean);
    return words.length
      ? items.filter((item) => {
          const itemText = toSearchText(getText(item));
          return words.every((word) => itemText.includes(word));
        })
      : items;
  }, [items, getText, search]);

  return (
    <>
      {isSearchable && (
        <Search
          className={styles.search}
          closeButtonLabelText={t('clearSearch', 'Clear search')}
          labelText={label}
          onChange={(event) => setSearchText(event.target.value)}
          placeholder={label}
          size={size}
          value={search}
        />
      )}
      {matchingItems.length ? (
        // A new search starts on its first page.
        <Fragment key={search}>{children(matchingItems)}</Fragment>
      ) : (
        <p className={styles.noMatches}>{noMatchesText}</p>
      )}
    </>
  );
}

function toSearchText(text: string) {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
}
