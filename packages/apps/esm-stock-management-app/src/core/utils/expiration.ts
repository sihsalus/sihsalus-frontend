import dayjs from 'dayjs';
import { type CalendarDay, formatDay, parseDay } from './calendar-day';

/** The day printed on the package. */
export const parseExpiration = parseDay;

export const formatExpiration = formatDay;

/** The server stops counting the stock of a batch on the very day it expires. */
export function isExpired(expiration: CalendarDay) {
  const day = parseDay(expiration);
  return day ? !dayjs(day).isAfter(dayjs().startOf('day')) : false;
}
