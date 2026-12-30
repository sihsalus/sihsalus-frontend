import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocations } from '../../cohort-builder.resources';
import { type SearchByProps } from '../../types';
import SearchButtonSet from '../search-button-set/search-button-set';
import { DatesField, OptionsField } from '../search-fields/search-fields.component';
import { usePrograms } from './search-by-enrollments.resources';
import { type EnrollmentsSearchParams, getDescription, getQueryDetails } from './search-by-enrollments.utils';

const nothingChosen: EnrollmentsSearchParams = {
  completedFrom: null,
  completedTo: null,
  enrolledFrom: null,
  enrolledTo: null,
  selectedLocations: [],
  selectedPrograms: [],
};

const SearchByEnrollments: React.FC<SearchByProps> = ({ onSubmit }) => {
  const { t } = useTranslation();
  const programs = usePrograms();
  const locations = useLocations();
  const [enrollments, setEnrollments] = useState(nothingChosen);
  const [isLoading, setIsLoading] = useState(false);
  const change = (changes: Partial<EnrollmentsSearchParams>) =>
    setEnrollments((current) => ({ ...current, ...changes }));

  const submit = async () => {
    setIsLoading(true);
    await onSubmit(getQueryDetails(enrollments), getDescription(enrollments, t));
    setIsLoading(false);
  };

  return (
    <>
      <OptionsField
        id="programs"
        label={t('programs', 'Programs')}
        onChange={(selectedPrograms) => change({ selectedPrograms })}
        options={programs}
        placeholder={t('selectPrograms', 'Select programs')}
        value={enrollments.selectedPrograms}
      />
      <OptionsField
        id="program-locations"
        label={t('location', 'Location')}
        onChange={(selectedLocations) => change({ selectedLocations })}
        options={locations}
        placeholder={t('selectLocations', 'Select locations')}
        value={enrollments.selectedLocations}
      />
      <DatesField
        from={enrollments.enrolledFrom}
        fromLabel={t('enrolledBetween', 'Enrolled between')}
        id="enrolled"
        onChangeFrom={(enrolledFrom) => change({ enrolledFrom })}
        onChangeTo={(enrolledTo) => change({ enrolledTo })}
        to={enrollments.enrolledTo}
        toLabel={t('and', 'and')}
      />
      <DatesField
        from={enrollments.completedFrom}
        fromLabel={t('completedBetween', 'Completed between')}
        id="completed"
        onChangeFrom={(completedFrom) => change({ completedFrom })}
        onChangeTo={(completedTo) => change({ completedTo })}
        to={enrollments.completedTo}
        toLabel={t('and', 'and')}
      />
      <SearchButtonSet
        onHandleReset={() => setEnrollments(nothingChosen)}
        onHandleSubmit={submit}
        isLoading={isLoading}
      />
    </>
  );
};

export default SearchByEnrollments;
