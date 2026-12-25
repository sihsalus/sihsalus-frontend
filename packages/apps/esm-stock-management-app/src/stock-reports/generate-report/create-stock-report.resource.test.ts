import { getDefaultPeriod, writeEnd, writeParameters, writeStart } from './create-stock-report.resource';

describe('the dates of a report', () => {
  beforeEach(() => {
    vi.stubEnv('TZ', 'America/Lima');
    vi.useFakeTimers();
    // Nine at night of December 23 in Peru, when the server is already on the 24th.
    vi.setSystemTime(new Date('2026-12-24T02:00:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it('includes what was registered today, also at night', () => {
    expect(writeEnd(new Date(2026, 11, 23), 'days')).toBe('2026-12-24T02:00:00.000Z');
    expect(writeEnd(new Date(2026, 11, 20), 'days')).toBe('2026-12-20T05:00:00.000Z');
    expect(writeStart(new Date(2026, 11, 1), 'days')).toBe('2026-12-01T05:00:00.000Z');
  });

  it('writes the days in which a batch expires without an hour', () => {
    expect(writeStart(new Date(2026, 11, 23), 'expirations')).toBe('2026-12-23');
    expect(writeEnd(new Date(2027, 2, 23), 'expirations')).toBe('2027-03-23');
    expect(writeStart(null, 'expirations')).toBe('');
  });

  it('starts with the days that each kind of report needs', () => {
    const today = new Date(2026, 11, 23);

    expect(getDefaultPeriod('days')).toEqual({ endDate: today, startDate: new Date(2026, 11, 1) });
    expect(getDefaultPeriod('expirations')).toEqual({ endDate: new Date(2027, 2, 23), startDate: today });
    // Only whole months, because the one that has not ended would lower the average.
    expect(getDefaultPeriod('history')).toEqual({
      endDate: new Date(2026, 10, 30),
      startDate: new Date(2026, 8, 1),
    });
  });
});

describe('writeParameters', () => {
  it('writes one line for each value', () => {
    expect(
      writeParameters('STOCK_EXPIRY_REPORT', [
        { label: 'Place', parameter: 'Location', text: 'Main\nStore', value: 'store' },
        { label: 'Expires from', parameter: 'StartDate', text: '23 Dec 2026', value: '2026-12-23' },
      ]).split('\r\n'),
    ).toEqual([
      'param.report=STOCK_EXPIRY_REPORT',
      'param.Location.value=store',
      'param.Location.value.desc=Main Store',
      'param.Location.description=Place',
      'param.StartDate.value=2026-12-23',
      'param.StartDate.value.desc=23 Dec 2026',
      'param.StartDate.description=Expires from',
    ]);
  });
});
