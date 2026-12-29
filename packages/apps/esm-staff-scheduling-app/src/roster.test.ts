import { makeRoom, makeShift } from '../test-utils/roster-server';
import { addMonths, formatDay, getDaysOfMonth, toDay } from './dates';
import {
  countPlaces,
  countWorkedHours,
  findLongStretches,
  getHours,
  getSlots,
  groupByPerson,
  isRoomOpen,
  needsReview,
  overlap,
  reviewMonth,
} from './roster';

const month = '2027-01';

describe('the days of a month', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('knows how many each one has', () => {
    expect(getDaysOfMonth('2027-01')).toHaveLength(31);
    expect(getDaysOfMonth('2028-02').slice(-1)).toEqual(['2028-02-29']);
    expect(addMonths('2027-01', -1)).toBe('2026-12');
    expect(addMonths('2026-12', 1)).toBe('2027-01');
  });

  it.each(['America/Lima', 'UTC', 'Asia/Tokyo'])('is the same one in %s', (timeZone) => {
    vi.stubEnv('TZ', timeZone);
    expect(toDay(new Date(2027, 0, 31, 23, 30))).toBe('2027-01-31');
    expect(formatDay('2027-01-31')).toBe('Sun, Jan 31');
  });
});

describe('the hours of a shift', () => {
  it('ends on the next day when it does not end after it starts', () => {
    expect(getHours(makeShift('ana', '2027-01-04'))).toBe(6);
    expect(getHours(makeShift('ana', '2027-01-04', { kind: 'nightGuard' }))).toBe(12);
    expect(getHours(makeShift('ana', '2027-01-04', { endTime: '08:00', startTime: '08:00' }))).toBe(24);
  });

  it('does not count who is on call, nor what was suspended', () => {
    const shifts = [
      makeShift('ana', '2027-01-04'),
      makeShift('ana', '2027-01-05', { status: 'draft' }),
      makeShift('ana', '2027-01-06', { kind: 'onCall' }),
      makeShift('ana', '2027-01-07', { status: 'suspended' }),
    ];
    expect(countWorkedHours(shifts)).toBe(12);
  });

  it('finds who would have to be in two places at once', () => {
    const night = makeShift('ana', '2027-01-04', { kind: 'nightGuard' });
    expect(overlap(night, makeShift('ana', '2027-01-05'))).toBe(false);
    expect(overlap(night, makeShift('ana', '2027-01-05', { startTime: '06:30' }))).toBe(true);
    // The norm does not let anybody have a guard and be on call at the same time (6.2).
    expect(overlap(night, makeShift('ana', '2027-01-04', { kind: 'onCall' }))).toBe(true);
    expect(overlap(night, makeShift('ana', '2027-01-04', { kind: 'onCall', status: 'suspended' }))).toBe(false);
  });
});

describe('what should be looked at before publishing', () => {
  it('finds more than twelve hours in a row, also from one month to the next one', () => {
    const wholeDay = [makeShift('ana', '2027-01-04'), makeShift('ana', '2027-01-04', { kind: 'afternoon' })];
    expect(findLongStretches(wholeDay, month)).toEqual([]);
    expect(findLongStretches([...wholeDay, makeShift('ana', '2027-01-04', { kind: 'nightGuard' })], month)).toEqual([
      '2027-01-04',
    ]);
    const newYear = [makeShift('ana', '2026-12-31', { kind: 'nightGuard' }), makeShift('ana', '2027-01-01')];
    expect(findLongStretches(newYear, month)).toEqual(['2027-01-01']);
    expect(findLongStretches(newYear, '2026-12')).toEqual(['2026-12-31']);
    // Whoever is on call may not have to come.
    expect(
      findLongStretches([makeShift('ana', '2027-01-04', { kind: 'onCall' }), makeShift('ana', '2027-01-05')], month),
    ).toEqual([]);
  });

  it('knows whether a room is open during the whole shift', () => {
    const rooms = [makeRoom({ validUntil: '2027-01-15' })];
    expect(isRoomOpen(makeShift('ana', '2027-01-04'), rooms)).toBe(true);
    expect(isRoomOpen(makeShift('ana', '2027-01-04', { startTime: '06:00' }), rooms)).toBe(false);
    expect(isRoomOpen(makeShift('ana', '2027-01-09'), rooms)).toBe(false);
    expect(isRoomOpen(makeShift('ana', '2027-01-18'), rooms)).toBe(false);
    expect(isRoomOpen(makeShift('ana', '2027-01-04'), [makeRoom({ active: false })])).toBe(false);
    // Nothing is known about the others.
    expect(isRoomOpen(makeShift('ana', '2027-01-09', { locationUuid: 'ward' }), rooms)).toBe(true);
  });

  it('puts together the days of a room that never closes', () => {
    const always = makeRoom({ daysOfWeek: [0, 1, 2, 3, 4, 5, 6], endTime: '07:00', startTime: '07:00' });
    const night = makeShift('ana', '2027-01-04', { endTime: '08:00', kind: 'nightGuard' });
    expect(isRoomOpen(night, [always])).toBe(true);
    expect(isRoomOpen(night, [{ ...always, daysOfWeek: [1] }])).toBe(false);
  });

  it('puts together what a month has', () => {
    const shifts = getDaysOfMonth(month)
      .slice(0, 26)
      .map((date) => makeShift('ana', date));
    expect(reviewMonth(shifts, month, [])).toEqual({
      closedRooms: [],
      hours: 156,
      longConsultations: [],
      longStretches: [],
    });
    expect(needsReview(reviewMonth(shifts, month, []))).toBe(true);
    expect(needsReview(reviewMonth(shifts.slice(0, 25), month, []))).toBe(false);
    const consultation = makeShift('ana', '2027-01-04', { serviceUuid: 'medicine' });
    expect(reviewMonth([consultation], month, []).longConsultations).toEqual(['2027-01-04']);
  });
});

describe('the slots of a shift', () => {
  it('only offers the ones that fit in it', () => {
    const shift = makeShift('ana', '2027-01-04', {
      capacityPerSlot: 2,
      endTime: '09:10',
      serviceUuid: 'medicine',
      slotMinutes: 20,
      startTime: '08:00',
    });
    expect(getSlots(shift)).toEqual(['08:00', '08:20', '08:40']);
    expect(countPlaces(shift)).toBe(6);
    expect(getSlots({ ...shift, endTime: '00:30', startTime: '23:30', slotMinutes: 30 })).toEqual(['23:30', '00:00']);
    expect(countPlaces({ ...shift, serviceUuid: '' })).toBe(0);
  });
});

it('sorts the people by their names', () => {
  const shifts = [makeShift('rosa', '2027-01-04'), makeShift('ana', '2027-01-04'), makeShift('rosa', '2027-01-05')];
  expect(groupByPerson(shifts).map(({ shifts: own, uuid }) => [uuid, own.length])).toEqual([
    ['ana', 1],
    ['rosa', 2],
  ]);
});
