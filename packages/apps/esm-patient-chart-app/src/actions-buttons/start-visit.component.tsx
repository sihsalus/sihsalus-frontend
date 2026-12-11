import { OverflowMenuItem } from '@carbon/react';
import { useSession, useVisit } from '@openmrs/esm-framework';
import { launchPatientWorkspace } from '@openmrs/esm-patient-common-lib';
import React, { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import { canManuallyStartVisit } from '../visit/visit-access';
import styles from './action-button.scss';

interface StartVisitOverflowMenuItemProps {
  patient: fhir4.Patient;
}

const StartVisitOverflowMenuItem: React.FC<StartVisitOverflowMenuItemProps> = ({ patient }) => {
  const { t } = useTranslation();
  const { user } = useSession();
  const { activeVisit, currentVisit } = useVisit(patient?.id);
  const effectiveVisit = currentVisit ?? activeVisit;
  const isDeceased = Boolean(patient?.deceasedDateTime);
  const canStart = canManuallyStartVisit(user);

  const handleLaunchModal = useCallback(
    () =>
      launchPatientWorkspace('start-visit-workspace-form', {
        openedFrom: 'patient-chart-start-visit',
      }),
    [],
  );

  return (
    !effectiveVisit &&
    !isDeceased &&
    canStart && (
      <OverflowMenuItem
        className={styles.menuitem}
        itemText={t('startVisit', 'Start visit')}
        onClick={handleLaunchModal}
      />
    )
  );
};

export default StartVisitOverflowMenuItem;
