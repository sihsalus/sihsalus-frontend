import { ChemistryReference } from '@carbon/react/icons';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { asWritten } from '../../constant';
import { usePatientPendingOrders } from '../../hooks/usePatientPendingOrders';
import { type WardPatient } from '../../types';
import styles from '../ward-patient-card.scss';
import { CardItem } from './card-item.component';

interface WardPatientPendingOrderProps {
  label?: string;
  orderTypeUuid: string;
  wardPatient: WardPatient;
}

/** The orders of one type that nobody has attended yet in this visit. */
export const WardPatientPendingOrder: React.FC<WardPatientPendingOrderProps> = ({
  label,
  orderTypeUuid,
  wardPatient: { patient, visit },
}) => {
  const { t } = useTranslation();
  const { count } = usePatientPendingOrders(patient.uuid, orderTypeUuid, visit?.startDatetime?.split('T')[0]);

  // t('Labs', 'Labs')
  return count ? (
    <li className={styles.pendingItem}>
      <CardItem icon={ChemistryReference}>
        {t('pendingOrders', '{{label}}: {{count}} pending', {
          count,
          label: label ? t(label) : t('Orders', 'Orders'),
          ...asWritten,
        })}
      </CardItem>
    </li>
  ) : null;
};
