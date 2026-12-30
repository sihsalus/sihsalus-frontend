/** The priorities from I to IV of the Peruvian standard (NT 042-MINSA/DGSP-V.01), as they are configured. */
import type { Config, PriorityConfig } from '../config-schema';
import { type TriagePriority, triagePriorities } from '../emergency-workflow/utils/priority-calculator';
import type { EmergencyQueueEntry } from '../resources/emergency.resource';
import { isBeforeAttention } from './stage';

type QueuedPatient = Pick<EmergencyQueueEntry, 'queue' | 'priority'>;

export function getPriorityConfigByUuid(uuid: string | undefined, priorityConfigs: Array<PriorityConfig>) {
  return priorityConfigs.find(({ conceptUuid }) => conceptUuid === uuid);
}

export function getPriorityConfigByLevel(level: TriagePriority, priorityConfigs: Array<PriorityConfig>) {
  return priorityConfigs.find(({ code }) => code === `PRIORITY_${level}`);
}

/**
 * The priority from I to IV that triage gave to the patient, or null before that. The other queues
 * share a concept with Priority IV, "Urgencia menor", which is not the result of a triage.
 */
export function getAssignedPriority(patient: QueuedPatient, config: Config): TriagePriority | null {
  if (isBeforeAttention(patient, config)) return null;
  return (
    triagePriorities.find(
      (level) => getPriorityConfigByLevel(level, config.priorityConfigs)?.conceptUuid === patient.priority?.uuid,
    ) ?? null
  );
}

/**
 * The priority that sets the order and the limit of the wait. Until triage gives one, whoever arrived
 * as an emergency counts as Priority I, and everybody else as Priority II.
 */
export function getWaitingPriority(patient: QueuedPatient, config: Config): PriorityConfig | undefined {
  const { emergencyConceptUuid, priorityIConceptUuid, priorityIIConceptUuid } = config.concepts;
  const uuidBeforeTriage =
    patient.priority?.uuid === emergencyConceptUuid ? priorityIConceptUuid : priorityIIConceptUuid;
  return getPriorityConfigByUuid(
    isBeforeAttention(patient, config) ? uuidBeforeTriage : patient.priority?.uuid,
    config.priorityConfigs,
  );
}
