import { RadioButton, RadioButtonGroup } from '@carbon/react';
import { useConfig } from '@openmrs/esm-framework';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { PriorityTag } from '../../components/priority-tag.component';
import type { Config } from '../../config-schema';
import { getPriorityConfigByLevel } from '../../utils/priority-helpers';
import { formatMinutes } from '../../utils/waiting-time';
import { type TriagePriority, triagePriorities } from '../utils';
import styles from './priority-selector.component.scss';

interface PrioritySelectorProps {
  invalid?: boolean;
  onChange: (priority: TriagePriority) => void;
  value: TriagePriority | null;
}

/** The five priorities of the Peruvian standard, with what they mean and how long the patient can wait. */
const PrioritySelector: React.FC<PrioritySelectorProps> = ({ invalid, onChange, value }) => {
  const { t } = useTranslation();
  const { priorityConfigs } = useConfig<Config>();
  const definitions: Record<TriagePriority, string> = {
    I: t('priorityIDefinition', 'Riesgo inminente de muerte o de deterioro severo.'),
    II: t('priorityIIDefinition', 'Amenaza potencial para la vida o dolor muy intenso.'),
    III: t('priorityIIIDefinition', 'Sin riesgo potencial de muerte ni de secuelas.'),
    IV: t('priorityIVDefinition', 'Sin compromiso del estado general ni riesgo evidente.'),
    V: t('priorityVDefinition', 'Problema no urgente. Se atiende en Consulta Externa.'),
  };

  return (
    <RadioButtonGroup
      className={styles.priorities}
      invalid={invalid}
      invalidText={t('choosePriority', 'Elija una prioridad.')}
      legendText={t('priority', 'Prioridad')}
      name="emergency-priority"
      onChange={(level) => onChange(level as TriagePriority)}
      orientation="vertical"
      valueSelected={value ?? ''}
    >
      {triagePriorities.map((level) => {
        const priority = getPriorityConfigByLevel(level, priorityConfigs);
        return (
          priority && (
            <RadioButton
              key={level}
              labelText={
                <span className={styles.priority}>
                  <PriorityTag color={priority.color} label={priority.label} />
                  <span className={styles.name}>{priority.description}</span>
                  <span className={styles.wait}>
                    {priority.maxWaitTimeMinutes === 0
                      ? t('immediateAttention', 'Atención inmediata')
                      : t('waitUpTo', 'Hasta {{limit}}', { limit: formatMinutes(priority.maxWaitTimeMinutes) })}
                  </span>
                  <span className={styles.definition}>{definitions[level]}</span>
                </span>
              }
              value={level}
            />
          )
        );
      })}
    </RadioButtonGroup>
  );
};

export default PrioritySelector;
