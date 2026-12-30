import { useConfig } from '@openmrs/esm-framework';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import type { Config } from '../config-schema';
import type { EmergencyQueueEntry } from '../resources/emergency.resource';
import { getAssignedPriority, getPriorityConfigByLevel } from '../utils/priority-helpers';

/** The name and the color of a patient's priority: from I to IV or, before triage, only whether it is an emergency. */
export function usePriorityDisplay() {
  const { t } = useTranslation();
  const config = useConfig<Config>();

  return useCallback(
    (patient: Pick<EmergencyQueueEntry, 'queue' | 'priority'>): { color: string; label: string } => {
      const level = getAssignedPriority(patient, config);
      const priority = level && getPriorityConfigByLevel(level, config.priorityConfigs);
      if (priority) return { color: priority.color, label: priority.label };

      // The other names of the queues, such as "No Urgente", would read as the result of a triage nobody did.
      return patient.priority?.uuid === config.concepts.emergencyConceptUuid
        ? { color: 'red', label: t('emergency', 'Emergencia') }
        : { color: 'gray', label: t('priorityPending', 'Por asignar') };
    },
    [config, t],
  );
}
