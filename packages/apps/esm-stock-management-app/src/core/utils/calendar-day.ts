import { formatDate } from '@openmrs/esm-framework';
import dayjs from 'dayjs';

export type CalendarDay = Date | string | null | undefined;

/**
 * A day without an hour. The server keeps it as its midnight in UTC, so reading it as a moment would give the day
 * before in Peru.
 */
export function parseDay(day: CalendarDay): Date | null {
  if (!day) {
    return null;
  }
  if (day instanceof Date) {
    return day;
  }
  const date = dayjs(day.slice(0, 10));
  return date.isValid() ? date.toDate() : null;
}

export function formatDay(day: CalendarDay) {
  const date = parseDay(day);
  return date ? formatDate(date, { noToday: true, time: false }) : '';
}

/** How a day without an hour travels to the server. */
export const toServerDay = (day: Date) => dayjs(day).format('YYYY-MM-DD');
