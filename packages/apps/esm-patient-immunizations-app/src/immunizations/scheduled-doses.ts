import dayjs, { type Dayjs } from 'dayjs';
import type { ExistingDoses, ImmunizationGrouped } from '../types';
import type { ImmunizationSequence, ImmunizationSequenceDefinition } from '../types/fhir-immunization-domain';

/** Age at which the child schedule of NTS 246 (§6.2.2) ends: 11 years, 11 months and 29 days. */
export const childScheduleEndInMonths = 144;

export type ScheduledDoseStatus = 'recorded' | 'notRecorded' | 'upcoming' | 'outOfAge' | 'conditional';

export interface ScheduledDose {
  key: string;
  vaccineUuid: string;
  vaccineName: string;
  doseNumber: number;
  doseLabel: string;
  ageLabel?: string;
  /** Only for yearly doses, which have one row per year. */
  ageInYears?: number;
  status: ScheduledDoseStatus;
  /** First day of the recommended age. */
  start: Date;
  administeredOn?: string;
  /** Last day the norm allows an unrecorded dose, when less than a year remains. */
  lastDay?: Date;
  condition?: string;
  /** Nobody has recorded it, its age has come and its limit has not passed. */
  isDue: boolean;
}

/** The doses of the same age, as the vaccination card of every child groups them. */
export interface ScheduledAge {
  key: string;
  ageLabel?: string;
  ageInYears?: number;
  /** The day on which the child reaches this age. */
  start: Date;
  doses: Array<ScheduledDose>;
}

export interface IntervalConflict {
  vaccineName: string;
  occurrenceDateTime: string;
  /** Only for doses of the same vaccine. Different live vaccines need a month. */
  minIntervalInDays?: number;
}

/** First day on which the patient has the given age, in calendar months and never in approximate days. */
export function getDateAtAge(birthDate: string, months: number, days = 0): Dayjs {
  return dayjs(birthDate).startOf('day').add(months, 'month').add(days, 'day');
}

/** First day of the recommended age. The norm states months; published schedules state days. */
export function getRecommendedStart(birthDate: string, { minAgeInMonths, minAgeInDays }: ImmunizationSequence) {
  if (minAgeInMonths == null && minAgeInDays == null) {
    return null;
  }
  return minAgeInMonths == null ? getDateAtAge(birthDate, 0, minAgeInDays) : getDateAtAge(birthDate, minAgeInMonths);
}

/** First day on which the norm no longer allows the dose, even as catch-up. */
export function getCatchUpEnd(birthDate: string, { catchUpEndsAtMonths, catchUpEndsAtDays }: ImmunizationSequence) {
  if (catchUpEndsAtMonths == null && catchUpEndsAtDays == null) {
    return null;
  }
  return getDateAtAge(birthDate, catchUpEndsAtMonths ?? 0, catchUpEndsAtDays ?? 0);
}

/**
 * Lists the doses with a recommended age. A dose without a record is reported as such,
 * never as missed: it may have been given elsewhere.
 */
export function buildScheduledDoses(
  definitions: Array<ImmunizationSequenceDefinition>,
  vaccineNames: Map<string, string>,
  immunizations: Array<ImmunizationGrouped>,
  birthDate: string,
  today = dayjs(),
): Array<ScheduledDose> {
  return definitions
    .flatMap(({ vaccineConceptUuid: vaccineUuid, equivalentVaccineUuids = [], sequences }) => {
      const vaccineName = vaccineNames.get(vaccineUuid);
      if (!vaccineName) {
        return [];
      }
      const administeredDoses = immunizations
        .filter((group) => group.vaccineUuid === vaccineUuid || equivalentVaccineUuids.includes(group.vaccineUuid))
        .flatMap((group) => group.existingDoses)
        .filter((dose) => dose.status === 'completed');

      return sequences.flatMap((sequence) =>
        getDosePeriods(birthDate, sequence).flatMap(({ start, end, ageInYears }): Array<ScheduledDose> => {
          const administered = administeredDoses.find((dose) =>
            ageInYears === undefined
              ? Number(dose.doseNumber) === sequence.sequenceNumber
              : isWithin(dose.occurrenceDateTime, start, end),
          );
          const isPastEnd = end !== null && !today.isBefore(end);
          if (!administered && sequence.condition && isPastEnd) {
            return [];
          }

          const isUpcoming = today.isBefore(start);
          const status = getStatus({
            isRecorded: Boolean(administered),
            isPastEnd,
            isConditional: Boolean(sequence.condition),
            isUpcoming,
          });
          const endsSoon = status === 'notRecorded' && end !== null && end.diff(today, 'month') < 12;

          return [
            {
              key: `${vaccineUuid}-${sequence.sequenceNumber}-${ageInYears ?? ''}`,
              vaccineUuid,
              vaccineName,
              doseNumber: sequence.sequenceNumber,
              doseLabel: sequence.sequenceLabel,
              ageLabel: sequence.minsaLabel,
              ageInYears,
              status,
              start: start.toDate(),
              administeredOn: administered?.occurrenceDateTime,
              lastDay: endsSoon ? end.subtract(1, 'day').toDate() : undefined,
              condition: status === 'conditional' ? sequence.condition : undefined,
              isDue: status === 'notRecorded' || (status === 'conditional' && !isUpcoming),
            },
          ];
        }),
      );
    })
    .sort(
      (a, b) =>
        a.start.getTime() - b.start.getTime() ||
        a.vaccineName.localeCompare(b.vaccineName) ||
        a.doseNumber - b.doseNumber,
    );
}

/** Groups the doses by age. A yearly dose goes with the others that can be given from the same day. */
export function groupByAge(doses: Array<ScheduledDose>): Array<ScheduledAge> {
  const isYearly = ({ ageInYears }: ScheduledDose) => ageInYears !== undefined;
  const ages = new Map<string, ScheduledAge>();
  for (const dose of doses) {
    const start = dose.start;
    const { ageInYears, ageLabel } =
      (isYearly(dose) && doses.find((other) => !isYearly(other) && other.start.getTime() === start.getTime())) || dose;
    const key = `${start.getTime()}-${ageInYears ?? ageLabel}`;
    const age = ages.get(key) ?? { key, ageLabel, ageInYears, start, doses: [] };
    age.doses.push(dose);
    ages.set(key, age);
  }
  return [...ages.values()];
}

/** Leaves the doses that can be recorded today and the ones of the next age. */
export function getPendingAges(ages: Array<ScheduledAge>): Array<ScheduledAge> {
  const next = ages.find(({ doses }) => doses.some(({ status }) => status === 'upcoming'));
  return ages
    .map((age) => ({
      ...age,
      doses: age.doses.filter(({ isDue, status }) => isDue || (age === next && status !== 'recorded')),
    }))
    .filter(({ doses }) => doses.length > 0);
}

/**
 * Finds an administered dose too close to the one being recorded: the same vaccine before its
 * minimum interval, or another live parenteral vaccine on a different day less than a month apart
 * (NTS 246, annexes 1 and 2).
 */
export function findIntervalConflict(
  definitions: Array<ImmunizationSequenceDefinition>,
  immunizations: Array<ImmunizationGrouped>,
  vaccineUuid: string,
  vaccinationDate: Date,
  editedDoseUuid?: string,
): IntervalConflict | null {
  const definition = definitions.find(({ vaccineConceptUuid }) => vaccineConceptUuid === vaccineUuid);
  if (!definition) {
    return null;
  }
  const otherLiveVaccines = definition.isLiveParenteral
    ? definitions
        .filter(({ isLiveParenteral, vaccineConceptUuid }) => isLiveParenteral && vaccineConceptUuid !== vaccineUuid)
        .map(({ vaccineConceptUuid }) => vaccineConceptUuid)
    : [];
  const day = dayjs(vaccinationDate).startOf('day');

  const isTooClose = (dose: ExistingDoses, isSameVaccine: boolean): boolean => {
    if (dose.status !== 'completed' || !dose.occurrenceDateTime || dose.immunizationObsUuid === editedDoseUuid) {
      return false;
    }
    const otherDay = dayjs(dose.occurrenceDateTime).startOf('day');
    const [first, second] = otherDay.isBefore(day) ? [otherDay, day] : [day, otherDay];
    return isSameVaccine
      ? second.diff(first, 'day') < (definition.minIntervalInDays ?? 0)
      : !first.isSame(second) && second.isBefore(first.add(1, 'month'));
  };

  for (const group of immunizations) {
    const isSameVaccine = group.vaccineUuid === vaccineUuid;
    if (!isSameVaccine && !otherLiveVaccines.includes(group.vaccineUuid)) {
      continue;
    }
    const conflict = group.existingDoses.find((dose) => isTooClose(dose, isSameVaccine));
    if (conflict) {
      return {
        vaccineName: group.vaccineName,
        occurrenceDateTime: conflict.occurrenceDateTime,
        minIntervalInDays: isSameVaccine ? definition.minIntervalInDays : undefined,
      };
    }
  }

  return null;
}

/** A yearly dose has one period per year of age; any other dose has a single one. */
function getDosePeriods(
  birthDate: string,
  sequence: ImmunizationSequence,
): Array<{ start: Dayjs; end: Dayjs | null; ageInYears?: number }> {
  const start = getRecommendedStart(birthDate, sequence);
  if (!start) {
    return [];
  }
  const { minAgeInMonths, yearlyUntilMonths } = sequence;
  if (minAgeInMonths == null || yearlyUntilMonths == null) {
    return [{ start, end: getCatchUpEnd(birthDate, sequence) }];
  }

  const periods = [];
  for (let months = minAgeInMonths; months < yearlyUntilMonths; months += 12) {
    periods.push({
      start: getDateAtAge(birthDate, months),
      end: getDateAtAge(birthDate, months + 12),
      ageInYears: months / 12,
    });
  }
  return periods;
}

function isWithin(date: string | undefined, start: Dayjs, end: Dayjs | null): boolean {
  return Boolean(date) && !dayjs(date).isBefore(start) && (end === null || dayjs(date).isBefore(end));
}

function getStatus({
  isRecorded,
  isPastEnd,
  isConditional,
  isUpcoming,
}: Record<'isRecorded' | 'isPastEnd' | 'isConditional' | 'isUpcoming', boolean>): ScheduledDoseStatus {
  if (isRecorded) {
    return 'recorded';
  }
  if (isPastEnd) {
    return 'outOfAge';
  }
  if (isConditional) {
    return 'conditional';
  }
  return isUpcoming ? 'upcoming' : 'notRecorded';
}
