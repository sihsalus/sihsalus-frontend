import type { Config } from '../config-schema';
import type { EmergencyQueueEntry } from '../resources/emergency.resource';

/** What a patient goes through in the emergency service, in order. */
export const stages = ['waitingTriage', 'inTriage', 'waitingAttention', 'inAttention'] as const;
export type Stage = (typeof stages)[number];

/**
 * Whether triage has yet to give the patient a priority. It sends them to the attention queue, so this is
 * everybody in any other queue of the service, including the general one that Colas de servicio offers.
 */
export function isBeforeAttention({ queue }: Pick<EmergencyQueueEntry, 'queue'>, config: Config): boolean {
  return queue?.uuid !== config.emergencyAttentionQueueUuid;
}

export function getStage(queueEntry: Pick<EmergencyQueueEntry, 'queue' | 'status'>, config: Config): Stage {
  const isWaiting = queueEntry.status?.uuid === config.queueStatuses.waitingUuid;
  if (isBeforeAttention(queueEntry, config)) return isWaiting ? 'waitingTriage' : 'inTriage';
  return isWaiting ? 'waitingAttention' : 'inAttention';
}
