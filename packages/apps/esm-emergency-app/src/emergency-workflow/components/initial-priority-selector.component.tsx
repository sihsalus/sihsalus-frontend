/**
 * First classification of a patient, before triage:
 *
 * - "Emergencia" -> straight to the attention, as Priority I
 * - "Urgencia" -> to the triage queue, where the priority from I to IV is assigned
 */

import { RadioButton, RadioButtonGroup, Tag } from '@carbon/react';
import React, { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import styles from './initial-priority-selector.component.scss';

export type InitialPriority = 'emergency' | 'urgency';

interface InitialPrioritySelectorProps {
  value?: InitialPriority;
  onChange: (value: InitialPriority) => void;
  disabled?: boolean;
  invalid?: boolean;
}

const InitialPrioritySelector: React.FC<InitialPrioritySelectorProps> = ({
  value,
  onChange,
  disabled = false,
  invalid = false,
}) => {
  const { t } = useTranslation();
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (invalid) containerRef.current?.querySelector('input')?.focus();
  }, [invalid]);

  return (
    <div className={styles.container} ref={containerRef}>
      <RadioButtonGroup
        disabled={disabled}
        invalid={invalid}
        invalidText={t('chooseInitialPriority', 'Elija una opción.')}
        legendText={t('initialPriority', 'Prioridad inicial')}
        name="initial-priority"
        valueSelected={value || ''}
        onChange={(val: string) => onChange(val as InitialPriority)}
        orientation="vertical"
        className={styles.radioGroup}
      >
        <RadioButton
          value="emergency"
          labelText={
            <span className={styles.optionContent}>
              <span className={styles.optionHeader}>
                <span className={styles.optionLabel}>{t('emergency', 'Emergencia')}</span>
                <Tag as="span" size="sm" type="red">
                  {t('immediateAttention', 'Atención inmediata')}
                </Tag>
              </span>
              <span className={styles.optionDescription}>
                {t('emergencyDescription', 'En riesgo inminente de muerte. Ingresa con Prioridad I.')}
              </span>
            </span>
          }
        />
        <RadioButton
          value="urgency"
          labelText={
            <span className={styles.optionContent}>
              <span className={styles.optionHeader}>
                <span className={styles.optionLabel}>{t('urgency', 'Urgencia')}</span>
                <Tag as="span" size="sm" type="green">
                  {t('canWaitTriage', 'Puede esperar triaje')}
                </Tag>
              </span>
              <span className={styles.optionDescription}>
                {t('urgencyDescription', 'Sin riesgo inminente de muerte. Su prioridad se asigna en el triaje.')}
              </span>
            </span>
          }
        />
      </RadioButtonGroup>
    </div>
  );
};

export default InitialPrioritySelector;
