import { addDays, getDayNumber, getMonth, getWeekday } from './dates';

export type ShiftStatus = 'draft' | 'published' | 'suspended';

/**
 * The shifts of the Directiva Administrativa 355-MINSA/DGAIN-2024 (5.2.38), with the hours that the form proposes: it
 * says how long each one is, but not when it starts.
 */
export const shiftKinds = {
  morning: { code: 'M', endTime: '13:00', startTime: '07:00' },
  afternoon: { code: 'T', endTime: '19:00', startTime: '13:00' },
  dayGuard: { code: 'GD', endTime: '19:00', startTime: '07:00' },
  nightGuard: { code: 'GN', endTime: '07:00', startTime: '19:00' },
  communityGuard: { code: 'GC', endTime: '19:00', startTime: '07:00' },
  onCall: { code: 'R', endTime: '07:00', startTime: '19:00' },
  other: { code: 'O', endTime: '', startTime: '' },
};

export type ShiftKind = keyof typeof shiftKinds;

export interface Shift {
  id: string;
  /** How many patients can come at the same time. */
  capacityPerSlot: number;
  /** The day when it starts: a night guard ends in the next one. */
  date: string;
  endTime: string;
  kind: ShiftKind;
  locationName: string;
  locationUuid: string;
  notes?: string;
  providerName: string;
  providerUuid: string;
  /** Without a service, nobody can ask for an appointment in it. */
  serviceName: string;
  serviceUuid: string;
  slotMinutes: number;
  startTime: string;
  status: ShiftStatus;
}

/** When a room can be used. */
export interface RoomHours {
  id: string;
  active: boolean;
  daysOfWeek: Array<number>;
  endTime: string;
  locationName: string;
  locationUuid: string;
  startTime: string;
  validFrom?: string;
  validUntil?: string;
}

/** The working time of a month (5.25), the longest one without a rest (5.9) and the longest consultation (5.8). */
export const monthlyHours = 150;
export const continuousHours = 12;
export const consultationHours = 4;

const minutesPerDay = 24 * 60;

const toMinutes = (time: string) => {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
};

const toTime = (minutes: number) =>
  [Math.floor(minutes / 60) % 24, minutes % 60].map((part) => String(part).padStart(2, '0')).join(':');

/** From when to when, in minutes. What does not end after it starts ends on the next day. */
export function getSpan({ date, endTime, startTime }: Pick<Shift, 'date' | 'endTime' | 'startTime'>): [number, number] {
  const day = getDayNumber(date) * minutesPerDay;
  const start = day + toMinutes(startTime);
  const end = day + toMinutes(endTime);
  return [start, end > start ? end : end + minutesPerDay];
}

export function getHours(shift: Pick<Shift, 'date' | 'endTime' | 'startTime'>) {
  const [start, end] = getSpan(shift);
  return (end - start) / 60;
}

/** The hours of who is on call are not part of the working time, because they are not in the hospital (5.2.12 and 5.25). */
export const countWorkedHours = (shifts: Array<Shift>) =>
  shifts
    .filter(({ kind, status }) => kind !== 'onCall' && status !== 'suspended')
    .reduce((total, shift) => total + getHours(shift), 0);

/** Whether somebody would have to be in two places at once. */
export function overlap(first: Shift, second: Shift) {
  const [firstStart, firstEnd] = getSpan(first);
  const [secondStart, secondEnd] = getSpan(second);
  return (
    first.status !== 'suspended' && second.status !== 'suspended' && firstStart < secondEnd && secondStart < firstEnd
  );
}

/** The days of the month when somebody works, one shift after another, more hours than allowed without a rest. */
export function findLongStretches(shifts: Array<Shift>, month: string) {
  const stretches: Array<{ dates: Array<string>; end: number; start: number }> = [];
  shifts
    .filter(({ kind, status }) => kind !== 'onCall' && status !== 'suspended')
    .map(({ date, ...shift }) => ({ date, span: getSpan({ ...shift, date }) }))
    .sort((first, second) => first.span[0] - second.span[0])
    .forEach(({ date, span: [start, end] }) => {
      const last = stretches[stretches.length - 1];
      if (last && start <= last.end) {
        last.dates.push(date);
        last.end = Math.max(last.end, end);
      } else {
        stretches.push({ dates: [date], end, start });
      }
    });

  return stretches
    .filter(({ end, start }) => end - start > continuousHours * 60)
    .map(({ dates }) => dates.find((date) => getMonth(date) === month))
    .filter(Boolean);
}

const opensOn = ({ active, daysOfWeek, validFrom, validUntil }: RoomHours, date: string) =>
  active &&
  daysOfWeek.includes(getWeekday(date)) &&
  (!validFrom || date >= validFrom) &&
  (!validUntil || date <= validUntil);

/** Whether the room can be used during the whole shift. Nothing is known about a room without hours of its own. */
export function isRoomOpen(shift: Pick<Shift, 'date' | 'endTime' | 'locationUuid' | 'startTime'>, rooms: RoomHours[]) {
  const hours = rooms.filter(({ locationUuid }) => locationUuid === shift.locationUuid);
  if (!hours.length) {
    return true;
  }
  const [start, end] = getSpan(shift);
  // A room that is open at night, or all day long, does it in more than one day.
  const opened = [-1, 0, 1]
    .map((days) => addDays(shift.date, days))
    .flatMap((date) => hours.filter((room) => opensOn(room, date)).map((room) => getSpan({ ...room, date })))
    .sort((first, second) => first[0] - second[0])
    .reduce((until, [opens, closes]) => (opens <= until ? Math.max(until, closes) : until), start);
  return opened >= end;
}

/** What the head of a service should look at before publishing somebody's month. The norm allows it with a reason. */
export function reviewMonth(shifts: Array<Shift>, month: string, rooms: Array<RoomHours>) {
  const current = shifts.filter(({ date, status }) => getMonth(date) === month && status !== 'suspended');
  const getDates = (found: Array<Shift>) => Array.from(new Set(found.map(({ date }) => date))).sort();

  return {
    closedRooms: getDates(current.filter((shift) => !isRoomOpen(shift, rooms))),
    hours: countWorkedHours(current),
    longConsultations: getDates(current.filter((shift) => shift.serviceUuid && getHours(shift) > consultationHours)),
    longStretches: findLongStretches(shifts, month),
  };
}

export const needsReview = ({ closedRooms, hours, longConsultations, longStretches }: ReturnType<typeof reviewMonth>) =>
  hours > monthlyHours || closedRooms.length + longConsultations.length + longStretches.length > 0;

/** The hours when patients can come. What remains at the end is not enough for another one. */
export function getSlots(shift: Shift) {
  if (!shift.serviceUuid) {
    return [];
  }
  const minutes = Math.max(1, Number(shift.slotMinutes) || 1);
  const start = toMinutes(shift.startTime);
  return Array.from({ length: Math.floor((getHours(shift) * 60) / minutes) }, (_, index) =>
    toTime(start + index * minutes),
  );
}

export const countPlaces = (shift: Shift) => getSlots(shift).length * Math.max(1, Number(shift.capacityPerSlot) || 1);

/** The shifts of each person, in the order of their names. */
export function groupByPerson(shifts: Array<Shift>) {
  const people = new Map<string, { name: string; shifts: Array<Shift>; uuid: string }>();
  shifts.forEach((shift) => {
    const person = people.get(shift.providerUuid);
    if (person) {
      person.shifts.push(shift);
    } else {
      people.set(shift.providerUuid, { name: shift.providerName, shifts: [shift], uuid: shift.providerUuid });
    }
  });
  return Array.from(people.values()).sort((first, second) =>
    first.name.localeCompare(second.name, undefined, { sensitivity: 'base' }),
  );
}

export const sortByStart = <Item extends Shift>(shifts: Array<Item>) =>
  [...shifts].sort((first, second) => getSpan(first)[0] - getSpan(second)[0]);
