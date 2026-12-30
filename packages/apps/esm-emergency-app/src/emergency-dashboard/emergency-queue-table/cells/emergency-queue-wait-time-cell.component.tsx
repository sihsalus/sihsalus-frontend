import { Tag } from '@carbon/react';
import { WarningAlt } from '@carbon/react/icons';
import { useConfig } from '@openmrs/esm-framework';
import dayjs from 'dayjs';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Config } from '../../../config-schema';
import { formatMinutes, getExceededLimitInMinutes, getMinutesInEmergency } from '../../../utils/waiting-time';
import { type EmergencyQueueTableCellProps } from './emergency-queue-name-cell.component';
import styles from './emergency-queue-wait-time-cell.scss';

/** How long ago the patient arrived and, when it is too long, which limit was exceeded. */
export const EmergencyQueueWaitTimeCell: React.FC<EmergencyQueueTableCellProps> = ({ queueEntry }) => {
  const { t } = useTranslation();
  const config = useConfig<Config>();
  const [now, setNow] = useState(() => dayjs());

  useEffect(() => {
    const interval = setInterval(() => setNow(dayjs()), 60_000);
    return () => clearInterval(interval);
  }, []);

  const exceededLimit = getExceededLimitInMinutes(queueEntry, config, now);

  return (
    <div className={styles.waitTime}>
      <span>{formatMinutes(getMinutesInEmergency(queueEntry, config, now))}</span>
      {exceededLimit != null && (
        // Carbon draws no icon in small tags.
        <Tag renderIcon={WarningAlt} size="md" type="red">
          {exceededLimit === 0
            ? t('immediateAttention', 'Atención inmediata')
            : t('waitLimit', 'Límite: {{limit}}', { limit: formatMinutes(exceededLimit) })}
        </Tag>
      )}
    </div>
  );
};
