import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { getMonth, toDay } from '../dates';

/** The month in the address of the page, or the current one. */
export function useMonth(): [string, (month: string) => void] {
  const [searchParams, setSearchParams] = useSearchParams();
  const asked = searchParams.get('month') ?? '';
  const month = /^20\d\d-(0[1-9]|1[0-2])$/.test(asked) ? asked : getMonth(toDay(new Date()));

  const setMonth = useCallback(
    (next: string) => setSearchParams({ month: next }, { replace: true }),
    [setSearchParams],
  );

  return [month, setMonth];
}
