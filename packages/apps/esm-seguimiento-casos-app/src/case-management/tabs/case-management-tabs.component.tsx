import { DataTableSkeleton, Tab, TabList, TabPanel, TabPanels, Tabs } from '@carbon/react';
import { ErrorState, useSession } from '@openmrs/esm-framework';
import React from 'react';
import { useTranslation } from 'react-i18next';

import CaseList from '../table/case-management-list.component';
import { usePatientCases } from '../workspace/case-management.resource';

import styles from './case-management-tabs.scss';

const CaseManagementTabs: React.FC = () => {
  const { t } = useTranslation();
  const { user } = useSession();
  const { cases, error } = usePatientCases(user?.person?.uuid);

  if (!cases) {
    return (
      <div className={styles.container}>
        {error ? (
          <ErrorState error={error} headerTitle={t('caseManagemet', 'Case monitoring and follow-up')} />
        ) : (
          <DataTableSkeleton columnCount={3} role="progressbar" showHeader={false} showToolbar={false} />
        )}
      </div>
    );
  }

  const openCases = cases.filter(({ endDate }) => !endDate);
  const closedCases = cases.filter(({ endDate }) => Boolean(endDate));
  const openLabel = t('activeCases', 'Active follow-ups');
  const closedLabel = t('discontinuationCases', 'Closed follow-ups');

  return (
    <div className={styles.container}>
      <Tabs>
        <TabList aria-label={t('caseManagemet', 'Case monitoring and follow-up')} contained>
          <Tab>
            {openLabel} ({openCases.length})
          </Tab>
          <Tab>
            {closedLabel} ({closedCases.length})
          </Tab>
        </TabList>
        <TabPanels>
          <TabPanel className={styles.tabPanel}>
            <CaseList
              cases={openCases}
              emptyText={t('noActiveCasesToDisplay', 'There are no active follow-ups to display.')}
              label={openLabel}
            />
          </TabPanel>
          <TabPanel className={styles.tabPanel}>
            <CaseList
              cases={closedCases}
              emptyText={t('noInActiveCasesToDisplay', 'There are no closed follow-ups to display.')}
              isClosed
              label={closedLabel}
            />
          </TabPanel>
        </TabPanels>
      </Tabs>
    </div>
  );
};

export default CaseManagementTabs;
