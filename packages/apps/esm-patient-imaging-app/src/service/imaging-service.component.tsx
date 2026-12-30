import {
  DataTableSkeleton,
  InlineNotification,
  Select,
  SelectItem,
  Tab,
  TabList,
  TabPanel,
  TabPanels,
  Tabs,
} from '@carbon/react';
import { PageHeader, XrayPictogram } from '@openmrs/esm-framework';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import ImagingReadError from '../imaging/components/imaging-read-error.component';
import { withCount } from '../imaging/utils/help';
import ExamOrdersTable from './exam-orders-table.component';
import { type ExamStage, type ImagingOrder, useImagingOrders } from './imaging-orders.resource';
import styles from './imaging-service.scss';

const finishedTab = 2;
const periods = [30, 90, 365];

/** What the imaging service has to do: perform the requested exams, report them, and read those reports again. */
const ImagingService: React.FC = () => {
  const { t } = useTranslation();
  const [selectedTab, setSelectedTab] = useState(0);
  const [days, setDays] = useState(periods[0]);
  const toPerform = useImagingOrders('toPerform');
  const toReport = useImagingOrders('toReport');
  const finished = useImagingOrders('finished', { days, enabled: selectedTab === finishedTab });

  return (
    <div className={styles.page}>
      <PageHeader
        className={styles.pageHeader}
        illustration={<XrayPictogram />}
        title={t('Medical Imaging', 'Medical Imaging')}
      />
      <Tabs onChange={({ selectedIndex }) => setSelectedTab(selectedIndex)} selectedIndex={selectedTab}>
        <TabList aria-label={t('examsByStage', 'Exams by stage')}>
          <Tab>{withCount(t('examsToPerform', 'To perform'), toPerform.data)}</Tab>
          <Tab>{withCount(t('examsToReport', 'To report'), toReport.data)}</Tab>
          <Tab>{t('examsFinished', 'Finished')}</Tab>
        </TabList>
        <TabPanels>
          <TabPanel>
            <ExamList
              emptyText={t('noExamsToPerform', 'There are no exams to perform.')}
              error={toPerform.error}
              label={t('examsToPerform', 'To perform')}
              orders={toPerform.data}
              stage="toPerform"
            />
          </TabPanel>
          <TabPanel>
            <ExamList
              emptyText={t('noExamsToReport', 'There are no exams to report.')}
              error={toReport.error}
              label={t('examsToReport', 'To report')}
              orders={toReport.data}
              stage="toReport"
            />
          </TabPanel>
          <TabPanel>
            <Select
              className={styles.period}
              id="imaging-service-period"
              labelText={t('requestedPeriod', 'Requested')}
              onChange={(event) => setDays(Number(event.target.value))}
              value={days}
            >
              {periods.map((period) => (
                <SelectItem
                  key={period}
                  text={t('lastDays', 'In the last {{days}} days', { days: period })}
                  value={period}
                />
              ))}
            </Select>
            <ExamList
              emptyText={t('noExamsFinished', 'There are no finished exams in this period.')}
              error={finished.error}
              label={t('examsFinished', 'Finished')}
              orders={finished.data}
              stage="finished"
            />
          </TabPanel>
        </TabPanels>
      </Tabs>
    </div>
  );
};

interface ExamListProps {
  emptyText: string;
  error?: Error;
  label: string;
  orders?: Array<ImagingOrder>;
  stage: ExamStage;
}

const ExamList: React.FC<ExamListProps> = ({ emptyText, error, label, orders, stage }) => {
  const { t } = useTranslation();

  if (!orders) {
    return error ? (
      <ImagingReadError error={error} headerTitle={label} />
    ) : (
      <DataTableSkeleton columnCount={5} role="progressbar" showHeader={false} showToolbar={false} />
    );
  }

  return (
    <>
      {error && (
        <InlineNotification
          className={styles.outdated}
          hideCloseButton
          kind="warning"
          lowContrast
          title={t('examsOutdated', 'The list could not be refreshed. It may be out of date.')}
        />
      )}
      {orders.length ? <ExamOrdersTable label={label} orders={orders} stage={stage} /> : <p>{emptyText}</p>}
    </>
  );
};

export default ImagingService;
