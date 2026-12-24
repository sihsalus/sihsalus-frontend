import { mockConfig, mockQueueEntry } from '../../test-utils/queue-entry';
import {
  getAssignedPriority,
  getPriorityConfigByLevel,
  getPriorityConfigByUuid,
  getWaitingPriority,
} from './priority-helpers';

const { concepts, priorityConfigs } = mockConfig;

/** The general queue of the service, whose priorities are not the ones from I to IV. */
const generalQueue = { uuid: 'general-queue', display: 'Cola de Emergencia' };

describe('the configured priorities', () => {
  it('are found by their concept and by their level', () => {
    expect(getPriorityConfigByUuid(concepts.priorityIIConceptUuid, priorityConfigs)?.code).toBe('PRIORITY_II');
    expect(getPriorityConfigByUuid('another-concept', priorityConfigs)).toBeUndefined();
    expect(getPriorityConfigByLevel('IV', priorityConfigs)?.conceptUuid).toBe(concepts.priorityIVConceptUuid);
  });
});

describe('getAssignedPriority', () => {
  it('is the one that triage gave', () => {
    const patient = mockQueueEntry('ANA', { priorityUuid: concepts.priorityIIIConceptUuid, stage: 'waitingAttention' });
    expect(getAssignedPriority(patient, mockConfig)).toBe('III');
  });

  it('does not exist before triage, even if the queue calls somebody a minor urgency', () => {
    const patient = mockQueueEntry('ANA', { priorityUuid: concepts.priorityIVConceptUuid, queue: generalQueue });
    expect(getAssignedPriority(patient, mockConfig)).toBeNull();
    expect(getAssignedPriority(mockQueueEntry('LUIS'), mockConfig)).toBeNull();
  });

  it('does not guess a priority that is not from I to IV', () => {
    const patient = mockQueueEntry('ANA', { priorityUuid: 'another-concept', stage: 'waitingAttention' });
    expect(getAssignedPriority(patient, mockConfig)).toBeNull();
  });
});

describe('getWaitingPriority', () => {
  it.each([
    ['an emergency', { priorityUuid: concepts.emergencyConceptUuid }, 'PRIORITY_I'],
    ['an urgency', { priorityUuid: concepts.urgencyConceptUuid }, 'PRIORITY_II'],
    ['anybody in the general queue', { priorityUuid: 'another-concept', queue: generalQueue }, 'PRIORITY_II'],
  ])('before triage, counts %s by how they arrived', (_arrival, options, code) => {
    expect(getWaitingPriority(mockQueueEntry('ANA', options), mockConfig)?.code).toBe(code);
  });

  it('is the assigned one after triage', () => {
    const patient = mockQueueEntry('ANA', { priorityUuid: concepts.priorityIVConceptUuid, stage: 'inAttention' });
    expect(getWaitingPriority(patient, mockConfig)?.code).toBe('PRIORITY_IV');
  });
});
