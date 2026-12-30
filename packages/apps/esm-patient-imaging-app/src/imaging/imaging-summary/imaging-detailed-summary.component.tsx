import { Button, DataTableSkeleton, InlineNotification, Tab, TabList, TabPanel, TabPanels, Tabs } from '@carbon/react';
import { Add, Link, Upload } from '@carbon/react/icons';
import { isDesktop, launchWorkspace, useLayoutType } from '@openmrs/esm-framework';
import { type DefaultPatientWorkspaceProps, EmptyState } from '@openmrs/esm-patient-common-lib';
import { useTranslation } from 'react-i18next';
import { useRequestsByPatient, useStudiesByPatient } from '../../api';
import ImagingReadError from '../components/imaging-read-error.component';
import RequestProcedureTable from '../components/requests-details-table.component';
import StudiesDetailTable from '../components/studies-details-table.component';
import { addNewRequestWorkspace, linkStudiesFormWorkspace, uploadStudiesFormWorkspace } from '../constants';
import { useImagingAccess } from '../utils/use-imaging-access';
import styles from './imaging-detailed-summary.scss';

interface ImagingDetailedSummaryProps {
  patientUuid: string;
}

export default function ImagingDetailedSummary({ patientUuid }: ImagingDetailedSummaryProps) {
  const { t } = useTranslation();
  const { canWrite, isOnline } = useImagingAccess();
  const buttonSize = isDesktop(useLayoutType()) ? 'sm' : 'lg';
  const studies = useStudiesByPatient(patientUuid);
  const requests = useRequestsByPatient(patientUuid);
  const launch = (workspace: string) => {
    if (canWrite) launchWorkspace<DefaultPatientWorkspaceProps>(workspace, { patientUuid });
  };

  return (
    <section className={styles.summary} aria-label={t('Medical Imaging', 'Medical Imaging')}>
      {!isOnline && (
        <InlineNotification
          kind="warning"
          lowContrast
          hideCloseButton
          title={t('imagingOffline', 'Connect to the network to change imaging data or open images.')}
        />
      )}
      <Tabs key={patientUuid}>
        <TabList aria-label={t('imagingSections', 'Imaging sections')}>
          <Tab>{withCount(t('Studies', 'Studies'), studies.data)}</Tab>
          <Tab>{withCount(t('requests', 'Requests'), requests.data)}</Tab>
        </TabList>
        <TabPanels>
          <TabPanel>
            <div className={styles.actions}>
              <Button
                kind="ghost"
                size={buttonSize}
                renderIcon={Link}
                onClick={() => launch(linkStudiesFormWorkspace)}
                disabled={!canWrite}
              >
                {t('linkStudie', 'Link studies')}
              </Button>
              <Button
                kind="ghost"
                size={buttonSize}
                renderIcon={Upload}
                onClick={() => launch(uploadStudiesFormWorkspace)}
                disabled={!canWrite}
              >
                {t('uploadDicom', 'Upload images')}
              </Button>
            </div>
            {studies.isLoading ? (
              <DataTableSkeleton data-testid="studies-loading" role="progressbar" showHeader={false} zebra />
            ) : studies.error ? (
              <ImagingReadError error={studies.error} headerTitle={t('Studies', 'Studies')} />
            ) : studies.data?.length ? (
              <StudiesDetailTable studies={studies.data} patientUuid={patientUuid} />
            ) : (
              <EmptyState displayText={t('Studies', 'Studies')} headerTitle={t('Studies', 'Studies')} />
            )}
          </TabPanel>
          <TabPanel>
            {requests.isLoading ? (
              <DataTableSkeleton data-testid="requests-loading" role="progressbar" showHeader={false} zebra />
            ) : requests.error ? (
              <ImagingReadError error={requests.error} headerTitle={t('requests', 'Requests')} />
            ) : requests.data?.length ? (
              <>
                <div className={styles.actions}>
                  <Button
                    kind="ghost"
                    size={buttonSize}
                    renderIcon={Add}
                    onClick={() => launch(addNewRequestWorkspace)}
                    disabled={!canWrite}
                  >
                    {t('newRequest', 'New request')}
                  </Button>
                </div>
                <RequestProcedureTable requests={requests.data} studies={studies.data} patientUuid={patientUuid} />
              </>
            ) : (
              <EmptyState
                displayText={t('requests', 'Requests')}
                headerTitle={t('requests', 'Requests')}
                launchForm={canWrite ? () => launch(addNewRequestWorkspace) : undefined}
              />
            )}
          </TabPanel>
        </TabPanels>
      </Tabs>
    </section>
  );
}

function withCount(label: string, items?: Array<unknown>) {
  return items?.length ? `${label} (${items.length})` : label;
}
