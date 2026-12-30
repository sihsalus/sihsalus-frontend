import { formatDate, formatPartialDate, parseDate } from '@openmrs/esm-framework';
import type { Procedure } from './types';

/** An estimated date shows only the year or month that was recorded, also when that is the current one. */
export const formatStartDate = ({ estimatedStartDate, startDateTime }: Procedure): string => {
  if (estimatedStartDate) {
    return formatPartialDate(estimatedStartDate, { mode: 'wide', time: false, noToday: true }) ?? '--';
  }
  return startDateTime ? formatDate(parseDate(startDateTime), { mode: 'wide', time: true }) : '--';
};
