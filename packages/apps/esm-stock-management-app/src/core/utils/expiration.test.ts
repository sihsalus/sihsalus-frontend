import { formatExpiration, isExpired, parseExpiration } from './expiration';

describe('expiration', () => {
  beforeEach(() => {
    vi.stubEnv('TZ', 'America/Lima');
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2027-01-13T15:00:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it('reads the day that the package shows, which is still the day before in Peru when the server writes it', () => {
    const expiration = '2027-01-14T00:00:00.000+0000';

    expect(new Date(expiration).getDate()).toBe(13);
    expect(parseExpiration(expiration)).toEqual(new Date(2027, 0, 14));
    expect(formatExpiration(expiration)).toMatch(/^14\D+2027$/);
  });

  it('counts a batch as expired from the day of its date, like the server', () => {
    expect(isExpired('2027-01-12T00:00:00.000+0000')).toBe(true);
    expect(isExpired('2027-01-13T00:00:00.000+0000')).toBe(true);
    expect(isExpired('2027-01-14T00:00:00.000+0000')).toBe(false);
  });

  it('takes a batch without a date as one that does not expire', () => {
    expect(parseExpiration(null)).toBeNull();
    expect(formatExpiration(undefined)).toBe('');
    expect(isExpired(null)).toBe(false);
  });
});
