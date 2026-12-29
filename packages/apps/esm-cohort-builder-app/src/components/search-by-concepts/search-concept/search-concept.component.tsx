import { InlineLoading, Search } from '@carbon/react';
import { useDebounce } from '@openmrs/esm-framework';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type Concept } from '../../../types';
import { getConcepts } from './search-concept.resource';
import styles from './search-concept.scss';

interface SearchConceptProps {
  concept: Concept | null;
  searchText: string;
  setConcept: (concept: Concept | null) => void;
  setSearchText: (searchText: string) => void;
}

interface Found {
  concepts?: Array<Concept>;
  text: string;
}

export const SearchConcept: React.FC<SearchConceptProps> = ({ concept, searchText, setConcept, setSearchText }) => {
  const { t } = useTranslation();
  const [found, setFound] = useState<Found | null>(null);
  const text = useDebounce(searchText.trim(), 500);

  useEffect(() => {
    if (!text) {
      return;
    }
    // The answer for an earlier text may arrive last.
    let isCurrent = true;
    getConcepts(text).then(
      (concepts) => isCurrent && setFound({ concepts, text }),
      () => isCurrent && setFound({ text }),
    );
    return () => {
      isCurrent = false;
    };
  }, [text]);

  const choose = (chosen: Concept) => {
    setConcept(chosen);
    setSearchText(chosen.name);
  };

  const showFound = () => {
    if (found?.text !== searchText.trim()) {
      return <InlineLoading className={styles.loader} description={t('searching', 'Searching') + '...'} />;
    }
    if (!found.concepts) {
      return <p className={styles.concept}>{t('conceptsNotLoaded', 'The concepts could not be searched.')}</p>;
    }
    if (!found.concepts.length) {
      return (
        <p className={styles.concept}>
          {t('noMatchingConcepts', 'No concepts were found that match')} <strong>{found.text}</strong>
        </p>
      );
    }
    return (
      <ul className={styles.conceptList}>
        {found.concepts.map((one) => (
          <li key={one.uuid}>
            <button className={styles.concept} onClick={() => choose(one)} type="button">
              {one.name}
            </button>
          </li>
        ))}
      </ul>
    );
  };

  return (
    <div>
      <div className={styles.searchContainer}>
        <Search
          closeButtonLabelText={t('clearSearch', 'Clear search')}
          id="concept-search"
          labelText={t('searchConcepts', 'Search Concepts')}
          onChange={(event) => {
            setSearchText(event.target.value);
            setConcept(null);
          }}
          placeholder={t('searchConcepts', 'Search Concepts')}
          value={searchText}
        />
        {searchText.trim() && !concept && <div className={styles.search}>{showFound()}</div>}
      </div>
      {concept && (
        <p className={styles.text}>
          {t('chosenConcept', 'Chosen concept')}: <strong>{concept.name}</strong>
        </p>
      )}
    </div>
  );
};
