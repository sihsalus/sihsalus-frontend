import { getDefaultsFromConfigSchema } from '@openmrs/esm-framework';
import { type Config, configSchema } from '../config-schema';
import type { EmergencyQueueEntry } from '../resources/emergency.resource';
import { hasTriageRecord, isTriagePending } from './triage';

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

const triage = { encounterTypeUuid: config.triageEncounter.encounterTypeUuid };

describe('hasTriageRecord', () => {
  it('finds the triage among the records of the visit', () => {
    expect(hasTriageRecord({ visit: getVisit({ encounterTypeUuid: 'another-type' }, triage) }, config)).toBe(true);
  });

  it('does not count other records nor a deleted triage', () => {
    expect(hasTriageRecord({ visit: getVisit({ encounterTypeUuid: 'another-type' }) }, config)).toBe(false);
    expect(hasTriageRecord({ visit: getVisit({ ...triage, voided: true }) }, config)).toBe(false);
    expect(hasTriageRecord({ visit: undefined }, config)).toBe(false);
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
