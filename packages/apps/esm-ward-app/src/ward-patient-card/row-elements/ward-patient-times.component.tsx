import { formatDatetime, parseDate } from '@openmrs/esm-framework';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { useElapsedTime } from '../../hooks/useElapsedTime';
import { useIsOnThisWard } from '../../hooks/useIsOnThisWard';
import { type InpatientAdmission } from '../../types';
import styles from '../ward-patient-card.scss';

/** Since when a patient is in the hospital and, if they came from another ward, since when they are on this one. */
const WardPatientTimes: React.FC<{ inpatientAdmission?: InpatientAdmission | null }> = ({ inpatientAdmission }) => {
  const { t } = useTranslation();
  const getElapsedTime = useElapsedTime();
  const isOnThisWard = useIsOnThisWard(inpatientAdmission);
  const admittedAt = inpatientAdmission?.firstAdmissionOrTransferEncounter?.encounterDatetime;
  const arrivedAt = inpatientAdmission?.encounterAssigningToCurrentInpatientLocation?.encounterDatetime;

  return (
    <div className={styles.dotSeparatedChildren}>
      {admittedAt ? (
        <time dateTime={admittedAt} title={formatDatetime(parseDate(admittedAt))}>
          {t('timeSinceAdmission', 'Admitted {{timeSinceAdmission}} ago', {
            timeSinceAdmission: getElapsedTime(admittedAt),
          })}
        </time>
      ) : null}
      {isOnThisWard && arrivedAt && arrivedAt !== admittedAt ? (
        <time dateTime={arrivedAt} title={formatDatetime(parseDate(arrivedAt))}>
          {t('timeOnWard', 'Time on this ward: {{timeOnWard}}', { timeOnWard: getElapsedTime(arrivedAt) })}
        </time>
      ) : null}
    </div>
  );
};

export default WardPatientTimes;
