import { Tab, TabList, TabPanel, TabPanels, Tabs } from '@carbon/react';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';

import FuaFormatTable from '../fua/fuaFormatTable';
import FuaRequestTable from '../fua/fuaRequestTable';
import VisitTable from '../fua/visitTable';

import styles from './fua-tabs.scss';

const FuaOrdersTabs: React.FC = () => {
  const { t } = useTranslation();
  const [activeTabIndex, setActiveTabIndex] = useState(0);

  const handleTabChange = ({ selectedIndex }: { selectedIndex: number }) => {
    setActiveTabIndex(selectedIndex);
  };

  return (
    <div className={styles.tabs} data-testid="fua-tabs">
      <Tabs selectedIndex={activeTabIndex} onChange={handleTabChange}>
        <TabList aria-label={t('fuaManagement', 'Formato Único de Atención (FUA)')} contained>
          <Tab className={styles.tab}>{t('inProgressFuas', 'Visitas')}</Tab>
          <Tab className={styles.tab}>{t('completedFuas', 'Lista de Formatos FUA')}</Tab>
          <Tab className={styles.tab}>{t('allFuas', 'FUAs solicitados')}</Tab>
          <Tab className={styles.tab}>{t('envioFuas', 'Envio FUAs')}</Tab>
        </TabList>
        <TabPanels>
          <TabPanel className={styles.tabPanel}>
            <VisitTable />
          </TabPanel>
          <TabPanel className={styles.tabPanel}>
            <FuaFormatTable />
          </TabPanel>
          <TabPanel className={styles.tabPanel}>
            <FuaRequestTable statusFilter="all" />
          </TabPanel>
          <TabPanel className={styles.tabPanel}>
            <FuaRequestTable statusFilter="ENVIADO" />
          </TabPanel>
        </TabPanels>
      </Tabs>
    </div>
  );
};

export default FuaOrdersTabs;
