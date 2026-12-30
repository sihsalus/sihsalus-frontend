/**
 * How long a patient has been in the emergency service, and whether that is too long.
 *
 * The Peruvian standard (NTS 042-MINSA/DGSP-V.01, with the Anexo 1 of RM 625-2026) counts the wait
 * "desde la recepción hasta la atención del paciente" and sets its limit by priority. Its definitions
 * count it from triage, which is less strict. It also limits the stay to 12 hours.
 */
import dayjs, { type Dayjs } from 'dayjs';
import type { Config } from '../config-schema';
import type { EmergencyQueueEntry } from '../resources/emergency.resource';
import { getWaitingPriority } from './priority-helpers';
import { getStage } from './stage';

export const maxStayInMinutes = 12 * 60;

type QueuedPatient = Pick<EmergencyQueueEntry, 'startedAt' | 'visit' | 'queue' | 'status' | 'priority'>;

/**
 * When the patient arrived. Every move between queues starts a new entry, so its own start
 * would hide the previous wait. It is used only when the visit belongs to another service.
 */
export function getArrivalTime(
  { startedAt, visit }: Pick<QueuedPatient, 'startedAt' | 'visit'>,
  emergencyVisitTypeUuid: string,
): Dayjs {
  return dayjs(visit?.visitType?.uuid === emergencyVisitTypeUuid ? visit.startDatetime : startedAt);
}

export function getMinutesInEmergency(patient: QueuedPatient, config: Config, now = dayjs()): number {
  return Math.max(now.diff(getArrivalTime(patient, config.emergencyVisitTypeUuid), 'minute'), 0);
}

/** Triage is part of the wait, which ends when somebody starts the emergency attention. */
export function isWaitingForAttention(patient: QueuedPatient, config: Config): boolean {
  return getStage(patient, config) !== 'inAttention';
}

/**
 * The limit in minutes that the patient has gone over, or null. It is 0 for whoever must be
 * attended immediately and is still waiting.
 */
export function getExceededLimitInMinutes(patient: QueuedPatient, config: Config, now = dayjs()): number | null {
  const minutes = getMinutesInEmergency(patient, config, now);
  const waitLimit = isWaitingForAttention(patient, config)
    ? getWaitingPriority(patient, config)?.maxWaitTimeMinutes
    : null;

  if (waitLimit != null && (waitLimit === 0 || minutes > waitLimit)) return waitLimit;
  return minutes > maxStayInMinutes ? maxStayInMinutes : null;
}

/** The most urgent first and, with the same priority, whoever arrived first. */
export function sortByUrgency<T extends QueuedPatient>(patients: Array<T>, config: Config): Array<T> {
  const getWeight = (patient: T) => getWaitingPriority(patient, config)?.sortWeight ?? Number.MAX_SAFE_INTEGER;
  const getArrival = (patient: T) => getArrivalTime(patient, config.emergencyVisitTypeUuid).valueOf();

  return [...patients].sort((a, b) => getWeight(a) - getWeight(b) || getArrival(a) - getArrival(b));
}

/** Writes "25 min", "1 h 25 min" or "2 d 3 h". The symbols are the same in every language. */
export function formatMinutes(total: number): string {
  const days = Math.floor(total / (24 * 60));
  const hours = Math.floor(total / 60) % 24;
  const minutes = total % 60;

  if (days > 0) return `${days} d ${hours} h`;
  if (hours === 0) return `${minutes} min`;
  return minutes === 0 ? `${hours} h` : `${hours} h ${minutes} min`;
}
