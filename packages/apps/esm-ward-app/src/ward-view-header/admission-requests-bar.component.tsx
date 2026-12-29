import { Button } from '@carbon/react';
import { ArrowRight, Movement } from '@carbon/react/icons';
import { isDesktop, launchWorkspace2, useAppContext, useLayoutType } from '@openmrs/esm-framework';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { useStartVisitWindowProps } from '../hooks/useStartVisitWindowProps';
import { type WardViewContext } from '../types';
import styles from './ward-view-header.scss';

/** Somebody is waiting for a place on the ward. */
const AdmissionRequestsBar: React.FC = () => {
  const { t } = useTranslation();
  const layout = useLayoutType();
  const startVisitWindowProps = useStartVisitWindowProps();
  const { wardPatientGroupDetails } = useAppContext<WardViewContext>('ward-view-context') ?? {};
  const count = wardPatientGroupDetails?.inpatientRequests?.length;

  return count ? (
    <div className={styles.requests}>
      <Movement aria-hidden="true" size={20} />
      <p>{t('admissionRequestsCount', '{{count}} admission request', { count })}</p>
      <Button
        kind="tertiary"
        onClick={() => void launchWorkspace2('admission-requests-workspace', {}, startVisitWindowProps)}
        renderIcon={ArrowRight}
        size={isDesktop(layout) ? 'sm' : 'lg'}
      >
        {t('reviewRequests', 'Review requests')}
      </Button>
    </div>
  ) : null;
};

export default AdmissionRequestsBar;
