import dayjs from 'dayjs';

const daysOfPregnancy = 280;
const daysPerWeek = 7;
/** A pregnancy without a recorded end is not counted further than this. */
const lastCountedWeek = 42;

export interface GestationalAge {
  weeks: number;
  days: number;
}

/**
 * The day of a recorded date. The server sends dates without time as midnight in
 * its own time zone, so the day is read as written instead of being converted.
 */
export function getRecordedDay(value: unknown): string | undefined {
  const day = typeof value === 'string' ? value.slice(0, 10) : '';
  return /^\d{4}-\d{2}-\d{2}$/.test(day) && dayjs(day).isValid() ? day : undefined;
}

/** Weeks and days since the first day of the last menstrual period. */
export function getGestationalAge(
  lastMenstrualPeriod: string | undefined,
  day: string | Date,
): GestationalAge | undefined {
  if (!lastMenstrualPeriod) return undefined;
  const days = dayjs(day).startOf('day').diff(dayjs(lastMenstrualPeriod).startOf('day'), 'day');
  return days < 0 || days >= (lastCountedWeek + 1) * daysPerWeek
    ? undefined
    : { weeks: Math.floor(days / daysPerWeek), days: days % daysPerWeek };
}

/** 280 days after the first day of the last menstrual period. */
export function getExpectedDueDate(lastMenstrualPeriod: string | undefined): string | undefined {
  return lastMenstrualPeriod ? dayjs(lastMenstrualPeriod).add(daysOfPregnancy, 'day').format('YYYY-MM-DD') : undefined;
}
