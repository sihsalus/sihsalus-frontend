import { getDefaultsFromConfigSchema } from '@openmrs/esm-framework';
import { type Config, configSchema } from '../config-schema';
import { getStage, isBeforeAttention } from './stage';

const config = getDefaultsFromConfigSchema(configSchema) as Config;
const { emergencyAttentionQueueUuid, emergencyTriageQueueUuid, queueStatuses } = config;

const toEntry = (queueUuid: string, statusUuid: string) => ({
  queue: { uuid: queueUuid, display: 'Queue' },
  status: { uuid: statusUuid, display: 'Status' },
});

describe('getStage', () => {
  it.each([
    ['waitingTriage', emergencyTriageQueueUuid, queueStatuses.waitingUuid],
    ['inTriage', emergencyTriageQueueUuid, queueStatuses.inServiceUuid],
    ['waitingAttention', emergencyAttentionQueueUuid, queueStatuses.waitingUuid],
    ['inAttention', emergencyAttentionQueueUuid, queueStatuses.inServiceUuid],
  ])('is %s according to the queue and its status', (stage, queueUuid, statusUuid) => {
    expect(getStage(toEntry(queueUuid, statusUuid), config)).toBe(stage);
  });

  it('asks for triage in the general queue of the service', () => {
    const inGeneralQueue = toEntry('general-emergency-queue', queueStatuses.waitingUuid);
    expect(getStage(inGeneralQueue, config)).toBe('waitingTriage');
    expect(isBeforeAttention(inGeneralQueue, config)).toBe(true);
  });

  it('keeps in the attention whoever finished it and has not left', () => {
    expect(getStage(toEntry(emergencyAttentionQueueUuid, queueStatuses.finishedServiceUuid), config)).toBe(
      'inAttention',
    );
  });
});
