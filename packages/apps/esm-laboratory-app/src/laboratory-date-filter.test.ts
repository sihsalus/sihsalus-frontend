import { act, renderHook } from '@testing-library/react';
import { useDateFilterState } from './laboratory-date-filter';

const midnight = (day: number) => new Date(2026, 11, day);
const openBeforeMidnight = () => {
  vi.useFakeTimers({ now: new Date(2026, 11, 23, 23, 59, 30) });
  return renderHook(() => useDateFilterState());
};
const passMidnight = () => act(() => vi.advanceTimersByTime(60_000));

afterEach(() => vi.useRealTimers());

it('moves a screen left open to the new day', () => {
  const { result } = openBeforeMidnight();
  expect(result.current.dateRange[0]).toEqual(midnight(23));

  passMidnight();
  expect(result.current.dateRange[0]).toEqual(midnight(24));
  expect(result.current.dateRange[1].getDate()).toBe(24);
});

it('extends a range that ended today and keeps where it starts', () => {
  const { result } = openBeforeMidnight();
  act(() => result.current.setDateRange([midnight(20), midnight(23)]));

  passMidnight();
  expect(result.current.dateRange[0]).toEqual(midnight(20));
  expect(result.current.dateRange[1].getDate()).toBe(24);
});

it('does not touch dates of the past', () => {
  const { result } = openBeforeMidnight();
  act(() => result.current.setDateRange([midnight(10), midnight(20)]));

  passMidnight();
  expect(result.current.dateRange).toEqual([midnight(10), midnight(20)]);
});
