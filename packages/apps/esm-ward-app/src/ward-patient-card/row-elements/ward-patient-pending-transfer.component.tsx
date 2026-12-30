import { Movement } from '@carbon/react/icons';
import { launchWorkspace2 } from '@openmrs/esm-framework';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { asWritten } from '../../constant';
import { getWardPatientGroupProps } from '../../hooks/useSharedPatient';
import { type WardPatient } from '../../types';
import styles from '../ward-patient-card.scss';
import { CardItem } from './card-item.component';

/** Where a patient of the ward is waiting to go. */
const WardPatientPendingTransfer: React.FC<{ wardPatient: WardPatient }> = ({ wardPatient }) => {
  const { t } = useTranslation();
  const { dispositionLocation, dispositionType } = wardPatient.inpatientRequest ?? {};

  if (dispositionType !== 'TRANSFER' && dispositionType !== 'DISCHARGE') {
    return null;
  }

  const getText = () => {
    if (dispositionType === 'DISCHARGE') {
      return t('pendingDischarge', 'Pending discharge');
    }

    return dispositionLocation
      ? t('transferToDispositionLocation', 'Pending transfer to {{location}}', {
          location: dispositionLocation.display ?? dispositionLocation.name,
          ...asWritten,
        })
      : t('pendingTransfer', 'Pending transfer');
  };

  return (
    <li className={styles.pendingItem}>
      <CardItem
        action={{
          label: t('cancelRequest', 'Cancel request'),
          onClick: () =>
            void launchWorkspace2(
              'ward-patient-cancel-admission-request-workspace',
              {},
              {},
              getWardPatientGroupProps(wardPatient),
            ),
        }}
        icon={Movement}
      >
        {getText()}
      </CardItem>
    </li>
  );
};

export default WardPatientPendingTransfer;
