import { Tag } from '@carbon/react';
import { WarningAlt } from '@carbon/react/icons';
import { useConfig } from '@openmrs/esm-framework';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { type Config } from '../../../config-schema';
import { useStageLabels } from '../../../hooks/useStageLabels';
import { getStage } from '../../../utils/stage';
import { isTriagePending } from '../../../utils/visit-records';
import { type EmergencyQueueTableCellProps } from './emergency-queue-name-cell.component';
import styles from './emergency-queue-status-cell.scss';

/** Where the patient is: waiting for triage or for the attention, or already in one of them. */
export const EmergencyQueueStatusCell: React.FC<EmergencyQueueTableCellProps> = ({ queueEntry }) => {
  const { t } = useTranslation();
  const config = useConfig<Config>();
  const stageLabels = useStageLabels();
  const stage = getStage(queueEntry, config);
  const isWaiting = stage === 'waitingTriage' || stage === 'waitingAttention';

  return (
    <div className={styles.status}>
      <Tag size="md" type={isWaiting ? 'gray' : 'blue'}>
        {stageLabels[stage]}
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
