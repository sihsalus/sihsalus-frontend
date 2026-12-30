import { useAppContext } from '@openmrs/esm-framework';
import dayjs from 'dayjs';
import { useEffect, useMemo, useState } from 'react';
import type { DateFilterContext } from './types';

export const dateFilterContextName = 'laboratory-date-filter';

const getToday = (): [Date, Date] => [dayjs().startOf('day').toDate(), new Date()];

/**
 * Dates of the worklist. A range that ends today moves to the new day at midnight: otherwise a
 * screen left open overnight keeps showing yesterday and hides the orders that arrive.
 */
export function useDateFilterState(): DateFilterContext {
  const [dateRange, setDateRange] = useState(getToday);
  const [includePrevious, setIncludePrevious] = useState(true);

  useEffect(() => {
    let currentDay = dayjs();
    const timer = setInterval(() => {
      const lastDay = currentDay;
      currentDay = dayjs();
      if (!currentDay.isSame(lastDay, 'day')) {
        setDateRange((range) => {
          const [start, end] = range;
          if (!dayjs(end).isSame(lastDay, 'day')) {
            return range;
          }
          const [today, now] = getToday();
          return [dayjs(start).isSame(lastDay, 'day') ? today : start, now];
        });
      }
    }, 60_000);
    return () => clearInterval(timer);
  }, []);

  return useMemo(
    () => ({ dateRange, setDateRange, includePrevious, setIncludePrevious }),
    [dateRange, includePrevious],
  );
}

/** Dates chosen in the dashboard, or today while the dashboard has not published them. */
export function useDateFilter(): DateFilterContext {
  const [fallback] = useState<DateFilterContext>(() => ({
    dateRange: getToday(),
    setDateRange: () => {},
    includePrevious: true,
    setIncludePrevious: () => {},
  }));
  return useAppContext<DateFilterContext>(dateFilterContextName) ?? fallback;
}
