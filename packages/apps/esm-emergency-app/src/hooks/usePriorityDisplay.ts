import { useConfig } from '@openmrs/esm-framework';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import type { Config } from '../config-schema';
import type { EmergencyQueueEntry } from '../resources/emergency.resource';
import { getAssignedPriority, getPriorityConfigByLevel } from '../utils/priority-helpers';

/** The name and the color of a patient's priority: from I to IV or, before triage, how they arrived. */
export function usePriorityDisplay() {
  const { t } = useTranslation();
  const config = useConfig<Config>();

  return useCallback(
    (patient: Pick<EmergencyQueueEntry, 'queue' | 'priority'>): { color: string; label: string } => {
      const level = getAssignedPriority(patient, config);
      const priority = level && getPriorityConfigByLevel(level, config.priorityConfigs);
      if (priority) return { color: priority.color, label: priority.label };

      switch (patient.priority?.uuid) {
        case config.concepts.emergencyConceptUuid:
          return { color: 'red', label: t('emergency', 'Emergencia') };
        case config.concepts.urgencyConceptUuid:
          return { color: 'green', label: t('urgency', 'Urgencia') };
        default:
          return { color: 'gray', label: patient.priority?.display || t('unknownPriority', 'Sin prioridad') };
      }
    },
    [config, t],
  );
}
