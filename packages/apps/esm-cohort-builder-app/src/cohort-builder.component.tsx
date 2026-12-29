import { Tab, TabList, TabPanel, TabPanels, Tabs } from '@carbon/react';
import { getUserFacingErrorMessage, showSnackbar } from '@openmrs/esm-framework';
import { modulePrivileges, RequireModulePrivilege } from '@sihsalus/esm-rbac';
import classNames from 'classnames';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getCohortMembers, getDataSet, search } from './cohort-builder.resources';
import styles from './cohort-builder.scss';
import { addToHistory } from './cohort-builder.utils';
import Composition from './components/composition/composition.component';
import SavedCohorts from './components/saved-cohorts/saved-cohorts.component';
import SavedQueries from './components/saved-queries/saved-queries.component';
import SearchByConcepts from './components/search-by-concepts/search-by-concepts.component';
import SearchByDemographics from './components/search-by-demographics/search-by-demographics.component';
import SearchByDrugOrder from './components/search-by-drug-orders/search-by-drug-orders.component';
import SearchByEncounters from './components/search-by-encounters/search-by-encounters.component';
import SearchByEnrollments from './components/search-by-enrollments/search-by-enrollments.component';
import SearchByLocation from './components/search-by-location/search-by-location.component';
import SearchByPersonAttributes from './components/search-by-person-attributes/search-by-person-attributes.component';
import SearchHistory from './components/search-history/search-history.component';
import SearchResultsTable from './components/search-results-table/search-results-table.component';
import type { Patient, SearchParams } from './types';

interface TabItem {
  name: string;
  component: JSX.Element;
}

const CohortBuilderContent: React.FC = () => {
  const { t } = useTranslation();
  const [patients, setPatients] = useState<Patient[]>([]);
  const [isHistoryUpdated, setIsHistoryUpdated] = useState(true);

  const runSearch = (searchParams: SearchParams, queryDescription: string): Promise<boolean> => {
    return new Promise((resolve) => {
      setPatients([]);
      search(searchParams)
        .then(({ data: { rows } }) => {
          rows.forEach((patient: Patient) => {
            patient.id = patient.patientId.toString();
            patient.name = `${patient.firstname} ${patient.lastname}`;
          });
          setPatients(rows);
          addToHistory(queryDescription, rows, searchParams.query);
          showSnackbar({
            title: t('searchCompleted', 'Search completed'),
            kind: 'success',
            isLowContrast: true,
            subtitle: t('noOfResultsFound', '{{count}} results found', {
              count: rows.length,
            }),
          });
          setIsHistoryUpdated(true);
          resolve(true);
        })
        .catch((error) => {
          showSnackbar({
            title: t('error', 'Error'),
            kind: 'error',
            isLowContrast: false,
            subtitle: getUserFacingErrorMessage(error, t('tryAgainInAMoment', 'Try again in a moment.')),
          });
          resolve(true);
        });
    });
  };

  const getQueryResults = async (queryId: string) => {
    try {
      const patients = await getDataSet(queryId);
      setPatients(patients);
      showSnackbar({
        title: t('searchCompleted', 'Search completed'),
        kind: 'success',
        isLowContrast: true,
        subtitle: t('noOfResultsFound', '{{count}} results found', {
          count: patients.length,
        }),
      });
    } catch (error) {
      showSnackbar({
        title: t('error', 'Error'),
        kind: 'error',
        isLowContrast: false,
        subtitle: getUserFacingErrorMessage(error, t('tryAgainInAMoment', 'Try again in a moment.')),
      });
    }
  };

  const getCohortResults = async (cohortId: string) => {
    try {
      const patients = await getCohortMembers(cohortId);
      setPatients(patients);
      showSnackbar({
        title: t('searchCompleted', 'Search completed'),
        kind: 'success',
        isLowContrast: true,
        subtitle: t('noOfResultsFound', '{{count}} results found', {
          count: patients.length,
        }),
      });
    } catch (error) {
      showSnackbar({
        title: t('error', 'Error'),
        kind: 'error',
        isLowContrast: false,
        subtitle: getUserFacingErrorMessage(error, t('tryAgainInAMoment', 'Try again in a moment.')),
      });
    }
  };

  const tabs: TabItem[] = [
    {
      name: t('concepts', 'Concepts'),
      component: <SearchByConcepts onSubmit={runSearch} />,
    },
    {
      name: t('demographics', 'Demographics'),
      component: <SearchByDemographics onSubmit={runSearch} />,
    },
    {
      name: t('personAttributes', 'Person Attributes'),
      component: <SearchByPersonAttributes onSubmit={runSearch} />,
    },
    {
      name: t('encounters', 'Encounters'),
      component: <SearchByEncounters onSubmit={runSearch} />,
    },
    {
      name: t('location', 'Location'),
      component: <SearchByLocation onSubmit={runSearch} />,
    },
    {
      name: t('enrollments', 'Enrollments'),
      component: <SearchByEnrollments onSubmit={runSearch} />,
    },
    {
      name: t('drugOrder', 'Drug Order'),
      component: <SearchByDrugOrder onSubmit={runSearch} />,
    },
    {
      name: t('composition', 'Composition'),
      component: <Composition onSubmit={runSearch} />,
    },
    {
      name: t('savedCohorts', 'Saved Cohorts'),
      component: <SavedCohorts onViewCohort={getCohortResults} />,
    },
    {
      name: t('savedQueries', 'Saved Queries'),
      component: <SavedQueries onViewQuery={getQueryResults} />,
    },
  ];

  return (
    <div className={classNames(styles.mainContainer, styles.cohortBuilder)}>
      <div className={styles.content}>
        <h1 className={styles.title}>{t('cohortBuilder', 'Cohort Builder')}</h1>
        <div className={styles.tabContainer}>
          <h2 className={styles.heading}>{t('searchCriteria', 'Search Criteria')}</h2>
          <div className={styles.tabs}>
            <Tabs>
              <TabList aria-label={t('searchCriteria', 'Search Criteria')}>
                {tabs.map((tab: TabItem, index: number) => (
                  <Tab key={index}>{tab.name}</Tab>
                ))}
              </TabList>
              <TabPanels>
                {tabs.map((tab: TabItem, index: number) => (
                  <TabPanel key={index}>{tab.component}</TabPanel>
                ))}
              </TabPanels>
            </Tabs>
          </div>
        </div>
        <SearchResultsTable patients={patients} />
        <SearchHistory isHistoryUpdated={isHistoryUpdated} setIsHistoryUpdated={setIsHistoryUpdated} />
      </div>
    </div>
  );
};

const CohortBuilder: React.FC = () => (
  <RequireModulePrivilege privilege={modulePrivileges.cohortBuilder}>
    <CohortBuilderContent />
  </RequireModulePrivilege>
);

export default CohortBuilder;
