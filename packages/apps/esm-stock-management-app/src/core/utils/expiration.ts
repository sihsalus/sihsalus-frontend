import { formatDate } from '@openmrs/esm-framework';
import dayjs from 'dayjs';

type Expiration = Date | string | null | undefined;

/**
 * The day printed on the package. The server keeps a day as its midnight in UTC, so reading it as a moment would give
 * the day before in Peru.
 */
export function parseExpiration(expiration: Expiration): Date | null {
  if (!expiration) {
    return null;
  }
  if (expiration instanceof Date) {
    return expiration;
  }
  const day = dayjs(expiration.slice(0, 10));
  return day.isValid() ? day.toDate() : null;
}

export function formatExpiration(expiration: Expiration) {
  const day = parseExpiration(expiration);
  return day ? formatDate(day, { noToday: true, time: false }) : '';
}

/** The server stops counting the stock of a batch on the very day it expires. */
export function isExpired(expiration: Expiration) {
  const day = parseExpiration(expiration);
  return day ? !dayjs(day).isAfter(dayjs().startOf('day')) : false;
}
