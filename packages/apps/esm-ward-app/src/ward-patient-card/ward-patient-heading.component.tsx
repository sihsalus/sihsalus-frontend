import classNames from 'classnames';
import React, { type ReactNode } from 'react';
import { type WardPatient } from '../types';
import WardPatientBedNumber from './row-elements/ward-patient-bed-number.component';
import WardPatientIdentifier from './row-elements/ward-patient-identifier.component';
import WardPatientName from './row-elements/ward-patient-name.component';
import WardPatientTimes from './row-elements/ward-patient-times.component';
import styles from './ward-patient-card.scss';

interface WardPatientHeadingProps {
  children?: ReactNode;
  /** What tells the patient apart, besides their identifiers. */
  details: ReactNode;
  onOpen?: () => void;
  wardPatient: WardPatient;
}

/** Who a patient is, which bed they have and since when they are there. */
const WardPatientHeading: React.FC<WardPatientHeadingProps> = ({ children, details, onOpen, wardPatient }) => (
  <div className={classNames(styles.wardPatientCardRow, styles.heading)}>
    <div className={styles.nameRow}>
      <WardPatientBedNumber wardPatient={wardPatient} />
      <WardPatientName onOpen={onOpen} patient={wardPatient.patient} />
    </div>
    <div className={styles.dotSeparatedChildren}>
      <WardPatientIdentifier id="patient-identifier" patient={wardPatient.patient} />
      {details}
    </div>
    {children}
    <WardPatientTimes inpatientAdmission={wardPatient.inpatientAdmission} />
  </div>
);

export default WardPatientHeading;
