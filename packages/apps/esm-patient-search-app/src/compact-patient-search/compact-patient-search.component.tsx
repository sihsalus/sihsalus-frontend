import {
  getUserFacingErrorMessage,
  interpolateString,
  navigate,
  showSnackbar,
  useConfig,
  useDebounce,
} from '@openmrs/esm-framework';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { type PatientSearchConfig } from '../config-schema';
import useArrowNavigation from '../hooks/useArrowNavigation';
import { usePatientChartAccess } from '../patient-chart-access';
import { isPatientSearchTermValid, limitPatientSearchTerm } from '../patient-search-constants';
import { useInfinitePatientSearch, useRestPatients } from '../patient-search.resource';
import { useRecentlyViewedPatients } from '../recently-viewed-patients.store';
import PatientSearchBar from '../patient-search-bar/patient-search-bar.component';
import { PatientSearchContext } from '../patient-search-context';
import { CompactPatientSearchStatus } from '../ui-components/patient-search-status.component';

import styles from './compact-patient-search.scss';
import PatientSearch from './patient-search.component';
import RecentPatientsPreview from './recent-patients-preview.component';

interface CompactPatientSearchProps {
  isSearchPage: boolean;
  initialSearchTerm: string;
  onPatientSelect?: () => void;
  shouldNavigateToPatientSearchPage?: boolean;
}

const CompactPatientSearchComponent: React.FC<CompactPatientSearchProps> = ({
  initialSearchTerm,
  isSearchPage,
  onPatientSelect,
  shouldNavigateToPatientSearchPage,
}) => {
  const { t } = useTranslation();
  const canAccessPatientChart = usePatientChartAccess();

  const bannerContainerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [searchTerm, setSearchTerm] = useState(() => limitPatientSearchTerm(initialSearchTerm));
  const normalizedSearchTerm = searchTerm?.trim() ?? '';
  const debouncedSearchTerm = useDebounce(normalizedSearchTerm);
  const hasCurrentSearchTerm = Boolean(normalizedSearchTerm);
  const isDebouncing = normalizedSearchTerm !== debouncedSearchTerm;
  const shouldSearch = isPatientSearchTermValid(normalizedSearchTerm) && !isDebouncing;

  const config = useConfig<PatientSearchConfig>();
  const { showRecentlySearchedPatients } = config.search;

  const patientSearchResponse = useInfinitePatientSearch(debouncedSearchTerm, config.includeDead, shouldSearch);
  const { data: searchedPatients } = patientSearchResponse;

  const showRecentPatients = showRecentlySearchedPatients && canAccessPatientChart;
  const { recentlyViewedPatientUuids } = useRecentlyViewedPatients(showRecentPatients);

  const recentPatientResponse = useRestPatients(recentlyViewedPatientUuids, !hasCurrentSearchTerm);
  const { data: recentPatients, fetchError } = recentPatientResponse;
  const patientsForKeyboardNavigation = shouldSearch ? searchedPatients : !hasCurrentSearchTerm ? recentPatients : null;

  const handleFocusToInput = useCallback(() => {
    if (searchInputRef.current) {
      const inputElement = searchInputRef.current;
      inputElement.setSelectionRange(inputElement.value.length, inputElement.value.length);
      inputElement.focus();
    }
  }, []);

  const handleCloseSearchResults = useCallback(() => {
    setSearchTerm('');
    onPatientSelect?.();
  }, [onPatientSelect]);

  const handlePatientSelection = useCallback(
    (evt: React.KeyboardEvent<HTMLElement>, index: number) => {
      const patient = patientsForKeyboardNavigation?.[index];
      if (patient) {
        if (!canAccessPatientChart) {
          return;
        }

        evt.preventDefault();
        handleCloseSearchResults();
        navigate({
          to: interpolateString(config.search.patientChartUrl, {
            patientUuid: patient.uuid,
          }),
        });
      }
    },
    [handleCloseSearchResults, canAccessPatientChart, config.search.patientChartUrl, patientsForKeyboardNavigation],
  );

  const isEventFromFocusedResult = useCallback((event: React.KeyboardEvent<HTMLElement>, index: number) => {
    const result = bannerContainerRef.current?.children.item(index);
    return Boolean(result?.contains(event.target as Node));
  }, []);

  const { focusedResult, handleKeyPress, resetFocusedResult } = useArrowNavigation(
    canAccessPatientChart ? (patientsForKeyboardNavigation?.length ?? 0) : 0,
    handlePatientSelection,
    handleFocusToInput,
    {
      isEventFromFocusedResult,
      resetKey: normalizedSearchTerm,
    },
  );

  useEffect(() => {
    if (bannerContainerRef.current && focusedResult > -1) {
      (bannerContainerRef.current.children?.[focusedResult] as HTMLElement | undefined)?.focus();
      bannerContainerRef.current.children?.[focusedResult]?.scrollIntoView({
        behavior: 'smooth',
        block: 'end',
        inline: 'nearest',
      });
    } else if (bannerContainerRef.current && searchInputRef.current && focusedResult === -1) {
      handleFocusToInput();
    }
  }, [focusedResult, handleFocusToInput]);

  useEffect(() => {
    if (fetchError) {
      showSnackbar({
        kind: 'error',
        title: t('errorFetchingPatients', 'Error fetching patients'),
        subtitle: getUserFacingErrorMessage(
          fetchError,
          t('errorCopy', 'Sorry, there was an error. Please try again or contact the site administrator.'),
          { logContext: 'Error fetching recently viewed patients' },
        ),
      });
    }
  }, [fetchError, t]);

  const handleSubmit = useCallback(
    (submittedSearchTerm: string) => {
      const normalizedSearchTerm = submittedSearchTerm?.trim();

      if (shouldNavigateToPatientSearchPage && normalizedSearchTerm) {
        if (!isSearchPage) {
          globalThis.sessionStorage.setItem(
            'searchReturnUrl',
            `${globalThis.location.pathname}${globalThis.location.search}${globalThis.location.hash}`,
          );
        }
        navigate({
          to: `${globalThis.spaBase}/search?query=${encodeURIComponent(normalizedSearchTerm)}`,
        });
      }
    },
    [isSearchPage, shouldNavigateToPatientSearchPage],
  );

  const handleClear = useCallback(() => {
    setSearchTerm('');
  }, []);

  const handleSearchTermChange = (searchTerm: string) => setSearchTerm(limitPatientSearchTerm(searchTerm));

  return (
    <PatientSearchContext.Provider
      value={{
        patientClickSideEffect: handleCloseSearchResults,
      }}
    >
      <div
        aria-label={t('patientSearch', 'Patient search')}
        className={styles.patientSearchBar}
        onKeyDown={handleKeyPress}
        role="group"
      >
        <PatientSearchBar
          isCompact
          initialSearchTerm={initialSearchTerm ?? ''}
          onChange={handleSearchTermChange}
          onSubmit={handleSubmit}
          onClear={handleClear}
          onInputFocus={resetFocusedResult}
          ref={searchInputRef}
        />

        {!isSearchPage && <CompactPatientSearchStatus active={shouldSearch} response={patientSearchResponse} />}

        {!isSearchPage && shouldSearch && (
          <div className={styles.floatingSearchResultsContainer} data-testid="floatingSearchResultsContainer">
            <PatientSearch query={debouncedSearchTerm} ref={bannerContainerRef} {...patientSearchResponse} />
          </div>
        )}

        {!isSearchPage && !hasCurrentSearchTerm && showRecentPatients && (
          <div className={styles.floatingSearchResultsContainer} data-testid="floatingSearchResultsContainer">
            <RecentPatientsPreview ref={bannerContainerRef} {...recentPatientResponse} />
          </div>
        )}
      </div>
    </PatientSearchContext.Provider>
  );
};

export default CompactPatientSearchComponent;
