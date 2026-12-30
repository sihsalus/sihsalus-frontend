import type { Config } from '../config-schema';
import type { EmergencyQueueEntry } from '../resources/emergency.resource';
import { isBeforeAttention } from './stage';

/** Whether the patient's visit already has a triage record. */
export function hasTriageRecord({ visit }: Pick<EmergencyQueueEntry, 'visit'>, { triageEncounter }: Config): boolean {
  return (
    visit?.encounters?.some(
      ({ encounterType, voided }) => encounterType?.uuid === triageEncounter.encounterTypeUuid && !voided,
    ) ?? false
  );
}

/** Whoever goes straight to the attention, because their life is at risk, completes triage there. */
export function isTriagePending(queueEntry: Pick<EmergencyQueueEntry, 'queue' | 'visit'>, config: Config): boolean {
  return !isBeforeAttention(queueEntry, config) && !hasTriageRecord(queueEntry, config);
}
