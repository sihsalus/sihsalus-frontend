import { getDefaultsFromConfigSchema } from '@openmrs/esm-framework';
import { type Config, configSchema } from '../src/config-schema';
import type { EmergencyQueueEntry } from '../src/resources/emergency.resource';
import type { Stage } from '../src/utils/stage';

export const mockConfig = getDefaultsFromConfigSchema(configSchema) as Config;

const { concepts, emergencyAttentionQueueUuid, emergencyTriageQueueUuid, emergencyVisitTypeUuid, queueStatuses } =
  mockConfig;

const triageQueue = { uuid: emergencyTriageQueueUuid, display: 'Triage queue' };
const attentionQueue = { uuid: emergencyAttentionQueueUuid, display: 'Attention queue' };
const waiting = { uuid: queueStatuses.waitingUuid, display: 'Waiting' };
const inService = { uuid: queueStatuses.inServiceUuid, display: 'In service' };

const placeByStage: Record<Stage, Pick<EmergencyQueueEntry, 'queue' | 'status'>> = {
  waitingTriage: { queue: triageQueue, status: waiting },
  inTriage: { queue: triageQueue, status: inService },
  waitingAttention: { queue: attentionQueue, status: waiting },
  inAttention: { queue: attentionQueue, status: inService },
};

interface MockQueueEntryOptions extends Partial<Omit<EmergencyQueueEntry, 'priority'>> {
  minutesInEmergency?: number;
  priorityUuid?: string;
  stage?: Stage;
}

/** A synthetic patient who has just arrived and waits for triage, unless the options say something else. */
export function mockQueueEntry(
  name: string,
  {
    minutesInEmergency = 0,
    priorityUuid = concepts.urgencyConceptUuid,
    stage = 'waitingTriage',
    ...changes
  }: MockQueueEntryOptions = {},
): EmergencyQueueEntry {
  return {
    uuid: `${name} entry`,
    patient: { uuid: `${name} patient`, display: name },
    priority: { uuid: priorityUuid, display: 'Synthetic priority' },
    // Whoever changes of queue starts again in it, but has been in the service since the arrival.
    startedAt: new Date().toISOString(),
    visit: {
      uuid: `${name} visit`,
      display: 'Synthetic visit',
      visitType: { uuid: emergencyVisitTypeUuid },
      startDatetime: new Date(Date.now() - minutesInEmergency * 60_000).toISOString(),
      encounters: [],
    },
    ...placeByStage[stage],
    ...changes,
  };
}
