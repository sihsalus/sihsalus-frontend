import { Search } from '@carbon/react';
import { isDesktop, useLayoutType } from '@openmrs/esm-framework';
import React, { type ReactNode, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type DicomStudy } from '../../types';
import { imagingPageSize } from '../constants';
import { formatDicomDate, formatDicomPersonName } from '../utils/help';
import styles from './imaging-table.scss';

interface SearchableStudiesProps {
  studies: Array<DicomStudy>;
  children: (matchingStudies: Array<DicomStudy>) => ReactNode;
}

/** Offers a search only when the studies do not fit on one page. */
const SearchableStudies: React.FC<SearchableStudiesProps> = ({ studies, children }) => {
  const { t } = useTranslation();
  const size = isDesktop(useLayoutType()) ? 'sm' : 'lg';
  const [searchText, setSearchText] = useState('');
  const isSearchable = studies.length > imagingPageSize;
  // A search that can no longer be seen must not keep hiding studies.
  const search = isSearchable ? searchText : '';

  const matchingStudies = useMemo(() => {
    const words = toSearchText(search).split(' ').filter(Boolean);
    return studies.filter((study) => {
      const studyText = toSearchText(
        [
          study.studyDescription,
          formatDicomPersonName(study.patientName),
          study.studyDate,
          formatDicomDate(study.studyDate),
        ].join(' '),
      );
      return words.every((word) => studyText.includes(word));
    });
  }, [studies, search]);

  return (
    <>
      {isSearchable && (
        <Search
          className={styles.search}
          closeButtonLabelText={t('clearSearch', 'Clear search')}
          labelText={t('searchStudies', 'Search by name, study or date')}
          onChange={(event) => setSearchText(event.target.value)}
          placeholder={t('searchStudies', 'Search by name, study or date')}
          size={size}
          value={search}
        />
      )}
      {matchingStudies.length ? (
        // A new search starts on its first page.
        <React.Fragment key={search}>{children(matchingStudies)}</React.Fragment>
      ) : (
        <p className={styles.noMatches}>{t('noMatchingStudies', 'No study matches the search.')}</p>
      )}
    </>
  );
};

function toSearchText(text: string) {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
}

export default SearchableStudies;
