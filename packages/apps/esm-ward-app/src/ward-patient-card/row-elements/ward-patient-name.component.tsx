import { type Patient } from '@openmrs/esm-framework';
import React from 'react';
import { getPatientDisplayName } from '../../utils';
import styles from '../ward-patient-card.scss';

export interface WardPatientNameProps {
  /** What pressing the patient does. The whole card answers for the name. */
  onOpen?: () => void;
  patient: Patient;
}

const WardPatientName: React.FC<WardPatientNameProps> = ({ onOpen, patient }) => {
  const name = getPatientDisplayName({ patient });

  return onOpen ? (
    <button className={styles.wardPatientName} onClick={onOpen} type="button">
      {name}
    </button>
  ) : (
    <span className={styles.wardPatientName}>{name}</span>
  );
};

export default WardPatientName;
