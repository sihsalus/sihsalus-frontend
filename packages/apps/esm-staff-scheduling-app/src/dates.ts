import { getLocale } from '@openmrs/esm-framework';

/** Days are texts such as 2027-01-31 and months such as 2027-01, which no time zone can move. */
const readDay = (day: string) => new Date(`${day}T00:00:00Z`);

const millisecondsPerDay = 86_400_000;

export const getDayNumber = (day: string) => readDay(day).getTime() / millisecondsPerDay;

export const addDays = (day: string, days: number) =>
  new Date((getDayNumber(day) + days) * millisecondsPerDay).toISOString().slice(0, 10);

/** From 0, which is Sunday, to 6. */
export const getWeekday = (day: string) => readDay(day).getUTCDay();

export const getMonth = (day: string) => day.slice(0, 7);

export function addMonths(month: string, months: number) {
  const first = readDay(`${month}-01`);
  first.setUTCMonth(first.getUTCMonth() + months);
  return first.toISOString().slice(0, 7);
}

export function getDaysOfMonth(month: string) {
  const length = getDayNumber(`${addMonths(month, 1)}-01`) - getDayNumber(`${month}-01`);
  return Array.from({ length }, (_, index) => `${month}-${String(index + 1).padStart(2, '0')}`);
}

/** The day in which whoever looks at the page is. */
export function toDay(date: Date) {
  const [month, day] = [date.getMonth() + 1, date.getDate()].map((part) => String(part).padStart(2, '0'));
  return `${date.getFullYear()}-${month}-${day}`;
}

export const fromDay = (day: string) => new Date(`${day}T00:00:00`);

const format = (day: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(getLocale(), { ...options, timeZone: 'UTC' }).format(readDay(day));

export const formatMonth = (month: string) => format(`${month}-01`, { month: 'long', year: 'numeric' });

export const formatDay = (day: string) => format(day, { day: 'numeric', month: 'short', weekday: 'short' });

export const formatLongDay = (day: string) => format(day, { day: 'numeric', month: 'long', weekday: 'long' });

export const formatWeekday = (day: string, weekday: 'long' | 'narrow' | 'short') => format(day, { weekday });

/** A week that starts on Monday, as the working one does. */
export const week = [1, 2, 3, 4, 5, 6, 0];

/** The name of a day of the week, from 0, which is Sunday, to 6. */
export const getWeekdayName = (weekday: number, length: 'long' | 'narrow' | 'short') =>
  // The third of January of 2027 was a Sunday.
  formatWeekday(addDays('2027-01-03', weekday), length);
