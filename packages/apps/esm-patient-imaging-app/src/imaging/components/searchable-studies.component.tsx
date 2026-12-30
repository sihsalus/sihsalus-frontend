import React, { type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { type DicomStudy } from '../../types';
import { formatDicomDate, formatDicomPersonName } from '../utils/help';
import SearchableList from './searchable-list.component';

interface SearchableStudiesProps {
  studies: Array<DicomStudy>;
  children: (matchingStudies: Array<DicomStudy>) => ReactNode;
}

const getStudyText = (study: DicomStudy) =>
  [
    study.studyDescription,
    formatDicomPersonName(study.patientName),
    study.studyDate,
    formatDicomDate(study.studyDate),
  ].join(' ');

const SearchableStudies: React.FC<SearchableStudiesProps> = ({ studies, children }) => {
  const { t } = useTranslation();

  return (
    <SearchableList
      getText={getStudyText}
      items={studies}
      label={t('searchStudies', 'Search by name, study or date')}
      noMatchesText={t('noMatchingStudies', 'No study matches the search.')}
    >
      {children}
    </SearchableList>
  );
};

export default SearchableStudies;
