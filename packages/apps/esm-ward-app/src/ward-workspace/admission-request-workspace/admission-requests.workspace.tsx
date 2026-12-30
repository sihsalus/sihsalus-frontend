import { useAppContext, Workspace2 } from '@openmrs/esm-framework';
import { InlineNotice } from '@openmrs/esm-patient-common-lib';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { type WardViewContext } from '../../types';
import WardPatientSkeletonText from '../../ward-patient-card/row-elements/ward-patient-skeleton-text.component';
import styles from './admission-requests-workspace.scss';

/** Those who are waiting for a place on the ward. */
const AdmissionRequestsWorkspace: React.FC = () => {
  const { t } = useTranslation();
  const { wardPatientGroupDetails, WardPendingPatients } = useAppContext<WardViewContext>('ward-view-context') ?? {};
  const { inpatientRequests, requestsFailure } = wardPatientGroupDetails ?? {};

  return (
    <Workspace2 title={t('admissionRequests', 'Admission requests')}>
      <div className={styles.content}>
        {requestsFailure ? (
          <InlineNotice
            kind="error"
            subtitle={t('requestsOutdatedHelp', 'There may be others, or some may already be attended.')}
            title={t('errorLoadingPatientAdmissionRequests', 'Error loading patient admission requests')}
          />
        ) : null}
        {inpatientRequests?.length && WardPendingPatients ? (
          <ul className={styles.requests}>
            <WardPendingPatients />
          </ul>
        ) : inpatientRequests ? (
          <p>{t('noPendingAdmissionRequests', 'No pending admission requests')}</p>
        ) : requestsFailure ? null : (
          <WardPatientSkeletonText />
        )}
      </div>
    </Workspace2>
  );
};

export default AdmissionRequestsWorkspace;
