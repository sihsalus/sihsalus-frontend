import React, { type ReactNode } from 'react';
import type { WardPatient } from '../../types';
import DefaultWardPatientCardHeader from '../../ward-view/default-ward/default-ward-patient-card-header.component';
import styles from './admission-request-card.scss';
import AdmissionRequestCardActions from './admission-request-card-actions.component';
import AdmissionRequestDetails from './admission-request-details.component';

interface AdmissionRequestCardProps {
  children?: ReactNode;
  /** Those of the same request who are attended together with the patient. */
  relatedTransferPatients?: WardPatient[];
  wardPatient: WardPatient;
}

const AdmissionRequestCard: React.FC<AdmissionRequestCardProps> = ({
  children,
  relatedTransferPatients,
  wardPatient,
}) => (
  <li className={styles.admissionRequestCard}>
    <DefaultWardPatientCardHeader wardPatient={wardPatient} />
    <AdmissionRequestDetails wardPatient={wardPatient} />
    {children}
    <AdmissionRequestCardActions relatedTransferPatients={relatedTransferPatients} wardPatient={wardPatient} />
  </li>
);

export default AdmissionRequestCard;
