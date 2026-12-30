import classNames from 'classnames';
import React from 'react';
import { type WardPatient } from '../../types';
import { useElementConfig } from '../../ward-view/ward-view.resource';
import { WardPatientPendingOrder } from '../row-elements/ward-patient-pending-order.component';
import WardPatientPendingTransfer from '../row-elements/ward-patient-pending-transfer.component';
import styles from '../ward-patient-card.scss';

export interface PendingItemsRowProps {
  id: string;
  wardPatient: WardPatient;
}

const PendingItemsRow: React.FC<PendingItemsRowProps> = ({ id, wardPatient }) => {
  const { orders, showPendingItems } = useElementConfig('pendingItems', id) ?? {};

  return showPendingItems ? (
    <ul className={classNames(styles.wardPatientCardRow, styles.pendingItems)}>
      <WardPatientPendingTransfer wardPatient={wardPatient} />
      {orders?.orderTypes?.map(({ label, uuid }) => (
        <WardPatientPendingOrder key={uuid} label={label} orderTypeUuid={uuid} wardPatient={wardPatient} />
      ))}
    </ul>
  ) : null;
};

export default PendingItemsRow;
