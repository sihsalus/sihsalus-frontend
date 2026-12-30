import { Tag } from '@carbon/react';
import { useConfig } from '@openmrs/esm-framework';
import classNames from 'classnames';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { type Config } from '../config-schema';
import { getPriorityConfigByUuid } from '../utils/priority-helpers';
import styles from './priority-tag.scss';

interface PriorityTagProps {
  priorityUuid?: string;
  /** The name of a priority that does not belong to the emergency service. */
  fallbackLabel?: string;
}

/** A priority from I to IV or, before triage, the initial classification of the patient. */
export const PriorityTag: React.FC<PriorityTagProps> = ({ fallbackLabel, priorityUuid }) => {
  const { t } = useTranslation();
  const { concepts, priorityConfigs } = useConfig<Config>();

  const getLabelAndColor = (): { label: string; color: string } => {
    const priority = getPriorityConfigByUuid(priorityUuid ?? '', priorityConfigs);
    if (priority) return priority;
    if (priorityUuid === concepts.emergencyConceptUuid) return { label: t('emergency', 'Emergencia'), color: 'red' };
    if (priorityUuid === concepts.urgencyConceptUuid) return { label: t('urgency', 'Urgencia'), color: 'green' };
    return { label: fallbackLabel || t('unknownPriority', 'Sin prioridad'), color: 'gray' };
  };
  const { label, color } = getLabelAndColor();

  return (
    <Tag
      as="span"
      // Carbon has neither orange nor yellow.
      className={classNames(styles.tag, { [styles.orange]: color === 'orange', [styles.yellow]: color === 'yellow' })}
      size="sm"
      type={color === 'red' || color === 'green' ? color : 'gray'}
    >
      {label}
    </Tag>
  );
};
