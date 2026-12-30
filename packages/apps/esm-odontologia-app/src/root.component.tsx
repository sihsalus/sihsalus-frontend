import { DentistryPictogram, ExtensionSlot, navigate, PageHeader, PageHeaderContent } from '@openmrs/esm-framework';
import { EmptyState } from '@openmrs/esm-patient-common-lib';
import { AppErrorBoundary } from '@sihsalus/esm-rbac';
import { useTranslation } from 'react-i18next';

import { odontologiaChartPath } from './constants';
import styles from './root.scss';

const openDentalChart = (patientUuid: string) =>
  navigate({ to: `${globalThis.getOpenmrsSpaBase()}patient/${patientUuid}/chart/${odontologiaChartPath}` });

/** This page opens outside the patient chart: without a patient there is no odontogram to show or record. */
export default function OdontologiaRoot() {
  const { t } = useTranslation();

  return (
    <AppErrorBoundary appName="esm-odontologia-app">
      <main className="omrs-main-content">
        <PageHeader>
          <PageHeaderContent title={t('dentalAttention', 'Dental care')} illustration={<DentistryPictogram />} />
        </PageHeader>
        <div className={styles.content}>
          <EmptyState
            headerTitle={t('noPatientSelected', 'No patient selected')}
            displayText={t('odontogram', 'Odontogram')}
            message={t('searchPatientForOdontogram', 'Search for a patient to open Dental care in their chart.')}
          />
          <ExtensionSlot
            name="patient-search-bar-slot"
            state={{ selectPatientAction: openDentalChart, buttonProps: { kind: 'secondary' } }}
          />
        </div>
      </main>
    </AppErrorBoundary>
  );
}
