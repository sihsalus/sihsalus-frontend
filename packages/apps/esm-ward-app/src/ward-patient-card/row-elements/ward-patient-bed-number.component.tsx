import { useFeatureFlag } from '@openmrs/esm-framework';
import classNames from 'classnames';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { useIsOnThisWard } from '../../hooks/useIsOnThisWard';
import { type WardPatient } from '../../types';
import styles from '../ward-patient-card.scss';

/** The bed of a patient. Whoever is on the ward without one has to be noticed too. */
const WardPatientBedNumber: React.FC<{ wardPatient: WardPatient }> = ({ wardPatient: { bed, inpatientAdmission } }) => {
  const { t } = useTranslation();
  const isBedManagementModuleInstalled = useFeatureFlag('bedmanagement-module');
  const isOnThisWard = useIsOnThisWard(inpatientAdmission);

  if (bed) {
    return <span className={styles.wardPatientBedNumber}>{bed.bedNumber}</span>;
  }

  return isBedManagementModuleInstalled && isOnThisWard ? (
    <span className={classNames(styles.wardPatientBedNumber, styles.empty)}>{t('noBed', 'No bed')}</span>
  ) : null;
};

export default WardPatientBedNumber;
