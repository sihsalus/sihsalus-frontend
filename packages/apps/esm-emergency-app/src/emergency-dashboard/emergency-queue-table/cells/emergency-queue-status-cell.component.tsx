import { Tag } from '@carbon/react';
import { WarningAlt } from '@carbon/react/icons';
import { useConfig } from '@openmrs/esm-framework';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { type Config } from '../../../config-schema';
import { isTriagePending } from '../../../utils/triage';
import { type EmergencyQueueTableCellProps } from './emergency-queue-name-cell.component';
import styles from './emergency-queue-status-cell.scss';

export const EmergencyQueueStatusCell: React.FC<EmergencyQueueTableCellProps> = ({ queueEntry }) => {
  const { t } = useTranslation();
  const config = useConfig<Config>();

  return (
    <div className={styles.status}>
      <Tag size="md" type="gray">
        {queueEntry.status?.display}
      </Tag>
      {isTriagePending(queueEntry, config) && (
        // Carbon draws no icon in small tags.
        <Tag renderIcon={WarningAlt} size="md" type="red">
          {t('triagePending', 'Sin triaje')}
        </Tag>
      )}
    </div>
  );
};
