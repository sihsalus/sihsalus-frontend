import { getExpectedDueDate, getGestationalAge, getRecordedDay } from './pregnancy-dates';

describe('getRecordedDay', () => {
  it.each([
    ['2026-03-05T00:00:00.000+0000', '2026-03-05'],
    ['2026-03-05', '2026-03-05'],
    ['no date', undefined],
    [null, undefined],
    [undefined, undefined],
  ])('reads %s as written', (value, day) => {
    expect(getRecordedDay(value)).toBe(day);
  });
});

describe('getGestationalAge', () => {
  it.each([
    ['2026-03-05', { weeks: 0, days: 0 }],
    ['2026-03-11', { weeks: 0, days: 6 }],
    ['2026-08-23', { weeks: 24, days: 3 }],
    ['2026-12-30', { weeks: 42, days: 6 }],
  ])('counts complete weeks and days on %s', (day, age) => {
    expect(getGestationalAge('2026-03-05', day)).toEqual(age);
  });

  it.each([
    ['2026-03-05', '2026-03-04'],
    ['2026-03-05', '2026-12-31'],
    [undefined, '2026-08-23'],
  ])('does not count from %s to %s', (lastMenstrualPeriod, day) => {
    expect(getGestationalAge(lastMenstrualPeriod, day)).toBeUndefined();
  });
});

describe('getExpectedDueDate', () => {
  it('adds 280 days', () => {
    expect(getExpectedDueDate('2026-03-05')).toBe('2026-12-10');
    expect(getExpectedDueDate(undefined)).toBeUndefined();
  });
});
