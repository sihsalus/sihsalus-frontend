import { Tab, TabList, TabPanel, TabPanels, Tabs } from '@carbon/react';
import React from 'react';
import { useTranslation } from 'react-i18next';

import ContactList from '../../contact-list/contact-list.component';
import FamilyHistory from '../../family-partner-history/family-history.component';
import { OtherRelationships } from '../../other-relationships/other-relationships.component';

import styles from './relationships-tabs.scss';

interface RelationshipsTabProps {
  patientUuid: string;
}

export const RelationshipsTab: React.FC<RelationshipsTabProps> = ({ patientUuid }) => {
  const { t } = useTranslation();
  return (
    <div className={styles.relationshipTabs}>
      <Tabs>
        <TabList className={styles.relationshipTablist} aria-label={t('familyRecord', 'Family record')} contained>
          <Tab className={styles.relationshipTab}>{t('family', 'Family')}</Tab>
          <Tab className={styles.relationshipTab}>{t('sexualContacts', 'Sexual contacts')}</Tab>
          <Tab className={styles.relationshipTab}>{t('otherRelationships', 'Other relationships')}</Tab>
        </TabList>
        <TabPanels>
          <TabPanel>
            <FamilyHistory patientUuid={patientUuid} />
          </TabPanel>
          <TabPanel>
            <ContactList patientUuid={patientUuid} />
          </TabPanel>
          <TabPanel>
            <OtherRelationships patientUuid={patientUuid} />
          </TabPanel>
        </TabPanels>
      </Tabs>
    </div>
  );
};
