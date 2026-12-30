import React, { type ReactNode } from 'react';
import { openWardPatient } from '../hooks/useSharedPatient';
import { type WardPatient, type WardPatientCardType } from '../types';
import styles from './ward-patient-card.scss';

interface WardPatientCardProps {
  children?: ReactNode;
  /** Who the patient is. Their name opens their panel. */
  Header: WardPatientCardType;

  /**
   * Related patients that are in the same bed as wardPatient. On transfer or bed swap
   * these related patients have the option to be transferred / swapped together
   */
  relatedTransferPatients?: WardPatient[];
  wardPatient: WardPatient;
}

const WardPatientCard: React.FC<WardPatientCardProps> = ({
  children,
  Header,
  relatedTransferPatients,
  wardPatient,
}) => (
  <div className={styles.wardPatientCard}>
    <Header onOpen={() => void openWardPatient(wardPatient, relatedTransferPatients)} wardPatient={wardPatient} />
    {children}
  </div>
);

export default WardPatientCard;
