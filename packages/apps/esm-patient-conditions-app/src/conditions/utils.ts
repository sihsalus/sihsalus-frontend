import { formatDate, formatPartialDate, parseDate } from '@openmrs/esm-framework';

/**
 * Compares two recorded dates by their instant. Undated entries come before dated ones.
 */
export function compareDates(x?: string, y?: string) {
  if (!x || !y) {
    return Number(Boolean(x)) - Number(Boolean(y));
  }
  return parseDate(x).getTime() - parseDate(y).getTime();
}

/**
 * Shows an onset with the precision it was recorded with. A complete date is a day without a time, read in the local
 * time zone like the edit form does. A year or a month stays partial, also when it is the current one.
 */
export function formatOnsetDate(date?: string) {
  if (!date) {
    return '--';
  }
  if (/^\d{4}-\d{2}-\d{2}/.test(date)) {
    return formatDate(parseDate(date), { mode: 'wide', time: false });
  }
  return formatPartialDate(date, { mode: 'wide', time: false, noToday: true }) ?? '--';
}
