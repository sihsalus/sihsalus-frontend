import { formatShortAge, getAgeInMonths } from './patient-age';

describe('patient age', () => {
  beforeEach(() => {
    vi.stubGlobal('i18next', { language: 'en' });
    vi.useFakeTimers({ now: new Date(2026, 11, 23, 15) });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it.each([
    ['1990-06-01T00:00:00.000-0500', '36 years'],
    ['2021-12-23T00:00:00.000-0500', '5 years'],
    ['2023-10-23T00:00:00.000-0500', '3 years 2 months'],
    ['2024-12-20T00:00:00.000-0500', '2 years'],
    ['2026-04-10', '8 months'],
    ['2026-12-11T00:00:00.000-0500', '12 days'],
    ['2026-12-23T00:00:00.000-0500', '0 days'],
  ])('writes the age of somebody born on %s in few words', (birthdate, expected) => {
    expect(formatShortAge(birthdate)).toBe(expected);
  });

  it.each([undefined, null, '', 'unknown', '2027-01-01'])(
    'says nothing without a valid birthdate (%s)',
    (birthdate) => {
      expect(formatShortAge(birthdate)).toBe('');
      expect(getAgeInMonths(birthdate)).toBeNull();
    },
  );
});
