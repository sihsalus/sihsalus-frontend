import { getDefaultsFromConfigSchema } from '@openmrs/esm-framework';
import { type Config, configSchema } from '../config-schema';
import type { EmergencyQueueEntry } from '../resources/emergency.resource';
import { hasAttentionRecord, hasTriageRecord, isTriagePending } from './visit-records';

const config = getDefaultsFromConfigSchema(configSchema) as Config;
const attentionQueue = { uuid: config.emergencyAttentionQueueUuid, display: 'Atención' };
const triageQueue = { uuid: config.emergencyTriageQueueUuid, display: 'Triaje' };

function getVisit(...encounters: Array<{ encounterTypeUuid: string; voided?: boolean }>) {
  return {
    uuid: 'visit',
    display: 'Emergencia',
    startDatetime: '2026-08-12T14:00:00.000Z',
    encounters: encounters.map(({ encounterTypeUuid, voided = false }, index) => ({
      uuid: `encounter-${index}`,
      encounterType: { uuid: encounterTypeUuid },
      voided,
    })),
  } as unknown as EmergencyQueueEntry['visit'];
}

const attention = { encounterTypeUuid: config.attentionEncounter.encounterTypeUuid };
const triage = { encounterTypeUuid: config.triageEncounter.encounterTypeUuid };

describe.each([
  ['hasTriageRecord', hasTriageRecord, triage, attention],
  ['hasAttentionRecord', hasAttentionRecord, attention, triage],
])('%s', (_name, hasRecord, record, anotherRecord) => {
  it('finds it among the records of the visit', () => {
    expect(hasRecord({ visit: getVisit(anotherRecord, record) }, config)).toBe(true);
  });

  it('does not count other records nor a deleted one', () => {
    expect(hasRecord({ visit: getVisit(anotherRecord) }, config)).toBe(false);
    expect(hasRecord({ visit: getVisit({ ...record, voided: true }) }, config)).toBe(false);
    expect(hasRecord({ visit: undefined }, config)).toBe(false);
  });
});

describe('isTriagePending', () => {
  it('points out who went to the attention without triage', () => {
    expect(isTriagePending({ queue: attentionQueue, visit: getVisit() }, config)).toBe(true);
    expect(isTriagePending({ queue: attentionQueue, visit: getVisit(triage) }, config)).toBe(false);
  });

  it('does not repeat it for everybody in the triage queue', () => {
    expect(isTriagePending({ queue: triageQueue, visit: getVisit() }, config)).toBe(false);
  });
});
