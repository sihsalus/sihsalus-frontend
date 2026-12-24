import React from 'react';
import { useTranslation } from 'react-i18next';

import { type Appointment } from '../types';

import styles from './metrics-card.scss';

interface MetricsCardProps {
  label: string;
  value: number | string;
  headerLabel: string;
  count?: { pendingAppointments: Array<Appointment>; arrivedAppointments: Array<Appointment>; missedCount?: number };
}

const MetricsCard: React.FC<MetricsCardProps> = ({ label, value, headerLabel, count }) => {
  const { t } = useTranslation();

  return (
    <article className={styles.card}>
      <h3 className={styles.title}>{headerLabel}</h3>
      <dl className={styles.metrics}>
        <div className={styles.total}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
        {count ? (
          <>
            <div>
              <dt>{t('checkedIn', 'Checked in')}</dt>
              <dd>{count.arrivedAppointments?.length}</dd>
            </div>
            <div>
              <dt>{t('notArrived', 'Not arrived')}</dt>
              <dd>{count.pendingAppointments?.length}</dd>
            </div>
          </>
        ) : null}
        {count?.missedCount != null ? (
          <div>
            <dt>{t('missed', 'Missed')}</dt>
            <dd>{count.missedCount}</dd>
          </div>
        ) : null}
      </dl>
    </article>
  );
};

export default MetricsCard;
