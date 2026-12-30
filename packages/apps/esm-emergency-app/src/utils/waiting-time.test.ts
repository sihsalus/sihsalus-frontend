import { getDefaultsFromConfigSchema } from '@openmrs/esm-framework';
import dayjs from 'dayjs';
import { type Config, configSchema } from '../config-schema';
import {
  formatMinutes,
  getArrivalTime,
  getExceededLimitInMinutes,
  getMinutesInEmergency,
  isWaitingForAttention,
} from './waiting-time';

const config = getDefaultsFromConfigSchema(configSchema) as Config;
const { concepts, emergencyAttentionQueueUuid, emergencyTriageQueueUuid, emergencyVisitTypeUuid, queueStatuses } =
  config;

const arrival = dayjs('2026-08-12T14:00:00.000Z');
const minutesLater = (minutes: number) => arrival.add(minutes, 'minute');

/** Somebody in the attention queue, who arrived 25 minutes before entering it. */
const patient = {
  startedAt: minutesLater(25).toISOString(),
  visit: {
    uuid: 'visit',
    display: 'Emergencia',
    visitType: { uuid: emergencyVisitTypeUuid },
    startDatetime: arrival.toISOString(),
  },
  queue: { uuid: emergencyAttentionQueueUuid, display: 'Atención' },
  status: { uuid: queueStatuses.waitingUuid, display: 'Esperando' },
  priority: { uuid: concepts.priorityIIConceptUuid, display: 'Prioridad II' },
};
const withPriority = (uuid: string) => ({ ...patient, priority: { uuid, display: '' } });
const inService = { status: { uuid: queueStatuses.inServiceUuid, display: 'Atendiéndose' } };
const triageQueue = { uuid: emergencyTriageQueueUuid, display: 'Triaje' };

describe('getMinutesInEmergency', () => {
  it('counts from the arrival, not from the last change of queue', () => {
    expect(getMinutesInEmergency(patient, config, minutesLater(40))).toBe(40);
  });

  it('counts from the entry in the queue when the visit belongs to another service', () => {
    const inpatient = { ...patient, visit: { ...patient.visit, visitType: { uuid: 'hospitalization' } } };
    expect(getArrivalTime(inpatient, emergencyVisitTypeUuid).toISOString()).toBe(patient.startedAt);
    expect(getMinutesInEmergency(inpatient, config, minutesLater(40))).toBe(15);
  });

  it('is never negative when the clock of this computer is slow', () => {
    expect(getMinutesInEmergency(patient, config, minutesLater(-3))).toBe(0);
  });
});

describe('isWaitingForAttention', () => {
  it('ends when somebody starts the emergency attention', () => {
    expect(isWaitingForAttention(patient, config)).toBe(true);
    expect(isWaitingForAttention({ ...patient, ...inService }, config)).toBe(false);
  });

  it('includes triage', () => {
    expect(isWaitingForAttention({ ...patient, ...inService, queue: triageQueue }, config)).toBe(true);
  });
});

describe('getExceededLimitInMinutes', () => {
  it.each([
    ['II', concepts.priorityIIConceptUuid, 10],
    ['III', concepts.priorityIIIConceptUuid, 30],
    ['IV', concepts.priorityIVConceptUuid, 60],
  ])('gives the limit of the standard for Priority %s once it is exceeded', (_level, uuid, limit) => {
    expect(getExceededLimitInMinutes(withPriority(uuid), config, minutesLater(limit))).toBeNull();
    expect(getExceededLimitInMinutes(withPriority(uuid), config, minutesLater(limit + 1))).toBe(limit);
  });

  it('is 0 from the first moment for Priority I, until the attention starts', () => {
    const critical = withPriority(concepts.priorityIConceptUuid);
    expect(getExceededLimitInMinutes(critical, config, arrival)).toBe(0);
    expect(getExceededLimitInMinutes({ ...critical, ...inService }, config, minutesLater(30))).toBeNull();
  });

  it('does not let whoever arrived as an urgency wait for triage longer than Priority II', () => {
    const inTriage = { ...withPriority(concepts.urgencyConceptUuid), queue: triageQueue };
    expect(getExceededLimitInMinutes(inTriage, config, minutesLater(10))).toBeNull();
    expect(getExceededLimitInMinutes(inTriage, config, minutesLater(11))).toBe(10);
  });

  it('does not let whoever arrived as an emergency wait', () => {
    const inTriage = { ...withPriority(concepts.emergencyConceptUuid), queue: triageQueue };
    expect(getExceededLimitInMinutes(inTriage, config, arrival)).toBe(0);
  });

  it('gives the 12 hours of the maximum stay to whoever is being attended', () => {
    const attended = { ...patient, ...inService };
    expect(getExceededLimitInMinutes(attended, config, minutesLater(12 * 60))).toBeNull();
    expect(getExceededLimitInMinutes(attended, config, minutesLater(12 * 60 + 1))).toBe(720);
  });

  it('only limits the stay when the priority is not known', () => {
    expect(getExceededLimitInMinutes(withPriority('another-priority'), config, minutesLater(300))).toBeNull();
    expect(getExceededLimitInMinutes(withPriority('another-priority'), config, minutesLater(800))).toBe(720);
  });
});

describe('formatMinutes', () => {
  it.each([
    [0, '0 min'],
    [59, '59 min'],
    [60, '1 h'],
    [85, '1 h 25 min'],
    [24 * 60, '1 d 0 h'],
    [51 * 60 + 40, '2 d 3 h'],
  ])('writes %i minutes as %s', (minutes, text) => {
    expect(formatMinutes(minutes)).toBe(text);
  });
});
