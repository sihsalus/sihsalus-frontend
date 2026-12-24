import { InlineNotification } from '@carbon/react';
import { useConfig } from '@openmrs/esm-framework';
import React from 'react';
import { useTranslation } from 'react-i18next';
import type { Config } from '../../config-schema';
import { useNow } from '../../hooks/useNow';
import { type EmergencyQueueFilters, useEmergencyQueueEntries } from '../../resources/emergency.resource';
import { getExceededLimitInMinutes, isWaitingForAttention } from '../../utils/waiting-time';
import styles from './emergency-alerts.scss';

interface EmergencyAlertsProps {
  filters?: EmergencyQueueFilters;
}

/** Warns about whoever should not be waiting any more, according to their priority. */
const EmergencyAlerts: React.FC<EmergencyAlertsProps> = ({ filters }) => {
  const { t } = useTranslation();
  const config = useConfig<Config>();
  const now = useNow();
  const { queueEntries = [] } = useEmergencyQueueEntries(filters);

  const exceededLimits = queueEntries
    .filter((queueEntry) => isWaitingForAttention(queueEntry, config))
    .map((queueEntry) => getExceededLimitInMinutes(queueEntry, config, now))
    .filter((limit) => limit != null);
  const immediateCount = exceededLimits.filter((limit) => limit === 0).length;
  const lateCount = exceededLimits.length - immediateCount;

  const [title, subtitle] = [
    immediateCount > 0 &&
      t('patientsNeedImmediateAttention', '{{count}} pacientes necesitan atención inmediata.', {
        count: immediateCount,
      }),
    lateCount > 0 &&
      t('patientsWaitedTooLong', '{{count}} pacientes superaron el tiempo máximo de espera.', { count: lateCount }),
  ].filter(Boolean);

  return title ? (
    <InlineNotification
      className={styles.alert}
      hideCloseButton
      kind={immediateCount > 0 ? 'error' : 'warning'}
      lowContrast
      subtitle={subtitle}
      title={title}
    />
  ) : null;
};

export default EmergencyAlerts;
