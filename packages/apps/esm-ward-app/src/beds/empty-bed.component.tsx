import classNames from 'classnames';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { type Bed } from '../types';
import wardPatientCardStyles from '../ward-patient-card/ward-patient-card.scss';
import { useBedStatusText } from './bed-status';
import styles from './ward-bed.scss';

interface EmptyBedProps {
  bed: Bed;
}

const EmptyBed: React.FC<EmptyBedProps> = ({ bed }) => {
  const { t } = useTranslation();
  const getStatusText = useBedStatusText();

  return (
    <li id={`bed-${bed.bedNumber}`} className={styles.emptyBed}>
      <span className={classNames(wardPatientCardStyles.wardPatientBedNumber, wardPatientCardStyles.empty)}>
        {bed.bedNumber}
      </span>
      <span>{[t('emptyBed', 'Empty bed'), getStatusText(bed.status)].filter(Boolean).join(' · ')}</span>
    </li>
  );
};

export default EmptyBed;
