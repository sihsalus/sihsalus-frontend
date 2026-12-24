import type { Config } from '../config-schema';
import type { EmergencyQueueEntry } from '../resources/emergency.resource';
import { isBeforeAttention } from './stage';

type Patient = Pick<EmergencyQueueEntry, 'visit'>;

function hasRecord({ visit }: Patient, encounterTypeUuid: string): boolean {
  return (
    visit?.encounters?.some(({ encounterType, voided }) => encounterType?.uuid === encounterTypeUuid && !voided) ??
    false
  );
}

/** Whether the patient's visit already has a triage record. */
export function hasTriageRecord(patient: Patient, { triageEncounter }: Config): boolean {
  return hasRecord(patient, triageEncounter.encounterTypeUuid);
}

/** Whether somebody has already written the first note of the attention. */
export function hasAttentionRecord(patient: Patient, { attentionEncounter }: Config): boolean {
  return hasRecord(patient, attentionEncounter.encounterTypeUuid);
}

/** Whoever goes straight to the attention, because their life is at risk, completes triage there. */
export function isTriagePending(queueEntry: Pick<EmergencyQueueEntry, 'queue' | 'visit'>, config: Config): boolean {
  return !isBeforeAttention(queueEntry, config) && !hasTriageRecord(queueEntry, config);
}
