import { type FetchResponse, openmrsFetch, restBaseUrl, useOpenmrsFetchAll } from '@openmrs/esm-framework';
import { type PickerOption } from '@openmrs/esm-patient-common-lib';
import { useMemo } from 'react';
import useSWR from 'swr';
import { getMonth } from './dates';
import { overlap, type RoomHours, type Shift } from './roster';

/**
 * Nothing in the server keeps shifts yet, so they are texts in its settings. A setting holds 64 KB, which the shifts of a
 * hospital would fill in a few weeks: there is one for each person and month, and another one for the rooms. That way two
 * heads of service can work at the same time without losing what the other one saves.
 */
const settingPrefix = 'sihsalus.staffScheduling.';
const roomsProperty = `${settingPrefix}rooms`;
/** Where everything was together. It is only read, for whoever has no setting of their own yet. */
const formerProperty = `${settingPrefix}roster`;

const getProperty = (month: string, providerUuid: string) => `${settingPrefix}${month}.${providerUuid}`;

interface Setting {
  property: string;
  uuid: string;
  value: string | null;
}

interface StoredRoster {
  resourceAvailabilities: Array<RoomHours>;
  shifts: Array<Shift>;
}

const getSettingsUrl = (property: string) =>
  `${restBaseUrl}/systemsetting?q=${encodeURIComponent(property)}&v=custom:(uuid,property,value)`;

/** What cannot be read must never be taken for an empty roster, which the next change would save. */
export class DamagedRosterError extends Error {
  constructor(readonly property: string) {
    super(`The setting ${property} is damaged`);
    this.name = 'DamagedRosterError';
  }
}

/** Somebody else gave the person another shift at the same time. */
export class OverlappingShiftError extends Error {
  constructor() {
    super('The person already has a shift at that time');
    this.name = 'OverlappingShiftError';
  }
}

const alreadyRead = new WeakMap<Setting, StoredRoster>();

function readSetting(setting?: Setting): StoredRoster {
  if (!setting?.value) {
    return { resourceAvailabilities: [], shifts: [] };
  }
  let roster = alreadyRead.get(setting);
  if (!roster) {
    let stored: Partial<StoredRoster> | null;
    try {
      stored = JSON.parse(setting.value);
    } catch {
      throw new DamagedRosterError(setting.property);
    }
    if (!stored || !Array.isArray(stored.shifts ?? []) || !Array.isArray(stored.resourceAvailabilities ?? [])) {
      throw new DamagedRosterError(setting.property);
    }
    roster = {
      resourceAvailabilities: stored.resourceAvailabilities ?? [],
      // The first shifts that were saved do not say of which kind they are.
      shifts: (stored.shifts ?? []).map((shift) => ({ ...shift, kind: shift.kind ?? 'other' })),
    };
    alreadyRead.set(setting, roster);
  }
  return roster;
}

/** The settings whose names start like this. */
function useSettings(property: string | null) {
  const { data, error, hasMore, isLoading, mutate } = useOpenmrsFetchAll<Setting>(
    property && getSettingsUrl(property),
    { partialData: true },
  );
  return {
    error,
    isLoading: isLoading || hasMore,
    refresh: () => mutate(),
    settings: hasMore ? undefined : data,
  };
}

/** Puts together what several settings say, and what went wrong with any of them. */
function combine<Result>(answers: Array<ReturnType<typeof useSettings>>, read: () => Result) {
  let data: Result | undefined;
  let error: unknown = answers.map((answer) => answer.error).find(Boolean);
  if (answers.every(({ settings }) => settings)) {
    try {
      data = read();
    } catch (damage) {
      error = damage;
    }
  }
  return {
    data,
    error,
    isLoading: answers.some(({ isLoading }) => isLoading),
    refresh: () => {
      for (const { refresh } of answers) {
        refresh();
      }
    },
  };
}

const findSetting = (settings: Array<Setting>, property: string) =>
  settings.find((setting) => setting.property === property);

/** The shifts that somebody had in a month when everything was together. */
const getFormerShifts = (former: Array<Setting>, month: string, providerUuid?: string) =>
  readSetting(findSetting(former, formerProperty)).shifts.filter(
    (shift) => getMonth(shift.date) === month && (!providerUuid || shift.providerUuid === providerUuid),
  );

/** Everybody's shifts in a month. */
export function useMonthShifts(month: string) {
  const own = useSettings(`${settingPrefix}${month}.`);
  const former = useSettings(formerProperty);

  return combine([own, former], () => {
    const saved = new Set(own.settings.map(({ property }) => property));
    return [
      ...own.settings.flatMap((setting) => readSetting(setting).shifts),
      ...getFormerShifts(former.settings, month).filter((shift) => !saved.has(getProperty(month, shift.providerUuid))),
    ];
  });
}

/** Somebody's shifts in a month. */
export function usePersonShifts(month: string, providerUuid?: string) {
  const property = getProperty(month, providerUuid);
  const own = useSettings(providerUuid ? property : null);
  const former = useSettings(formerProperty);

  return combine([own, former], () => {
    const setting = findSetting(own.settings, property);
    return setting ? readSetting(setting).shifts : getFormerShifts(former.settings, month, providerUuid);
  });
}

export function useRooms() {
  const own = useSettings(roomsProperty);
  const former = useSettings(formerProperty);

  return combine([own, former], () => {
    const setting = findSetting(own.settings, roomsProperty) ?? findSetting(former.settings, formerProperty);
    return readSetting(setting).resourceAvailabilities;
  });
}

const fetchSetting = async (property: string) => {
  const { data } = await openmrsFetch<{ results: Array<Setting> }>(getSettingsUrl(property));
  return findSetting(data.results, property);
};

const writeSetting = (property: string, roster: Partial<StoredRoster>, setting?: Setting) => {
  const value = JSON.stringify({ version: 2, updatedAt: new Date().toISOString(), ...roster });
  return openmrsFetch(`${restBaseUrl}/systemsetting${setting ? `/${setting.uuid}` : ''}`, {
    body: setting
      ? { value }
      : { description: 'Programación de turnos del personal de salud y de los ambientes', property, value },
    headers: { 'Content-Type': 'application/json' },
    method: 'POST',
  });
};

/** Changes the shifts that somebody has in the server right now, and not the ones that are in the screen. */
async function changeShifts(month: string, providerUuid: string, change: (shifts: Array<Shift>) => Array<Shift>) {
  const property = getProperty(month, providerUuid);
  const setting = await fetchSetting(property);
  const former = setting ? undefined : await fetchSetting(formerProperty);
  const shifts = setting ? readSetting(setting).shifts : getFormerShifts(former ? [former] : [], month, providerUuid);
  await writeSetting(property, { shifts: change(shifts) }, setting);
}

/** Adds shifts of one person in one month, in the place of the one that they replace. */
export const saveShifts = (month: string, providerUuid: string, added: Array<Shift>, replacedId?: string) =>
  changeShifts(month, providerUuid, (shifts) => {
    const kept = shifts.filter(({ id }) => id !== replacedId);
    if (added.some((shift) => kept.some((other) => overlap(shift, other)))) {
      throw new OverlappingShiftError();
    }
    return [...kept, ...added];
  });

export const removeShift = (month: string, { id, providerUuid }: Shift) =>
  changeShifts(month, providerUuid, (shifts) => shifts.filter((shift) => shift.id !== id));

/** Publishes the drafts among these shifts of one person. */
export const publishShifts = (month: string, providerUuid: string, ids: Array<string>) =>
  changeShifts(month, providerUuid, (shifts) =>
    shifts.map((shift) =>
      ids.includes(shift.id) && shift.status === 'draft' ? { ...shift, status: 'published' } : shift,
    ),
  );

async function changeRooms(change: (rooms: Array<RoomHours>) => Array<RoomHours>) {
  const setting = await fetchSetting(roomsProperty);
  const current = setting ?? (await fetchSetting(formerProperty));
  await writeSetting(
    roomsProperty,
    { resourceAvailabilities: change(readSetting(current).resourceAvailabilities) },
    setting,
  );
}

export const saveRoom = (room: RoomHours) =>
  changeRooms((rooms) =>
    rooms.some(({ id }) => id === room.id)
      ? rooms.map((other) => (other.id === room.id ? room : other))
      : [...rooms, room],
  );

export const removeRoom = (id: string) => changeRooms((rooms) => rooms.filter((room) => room.id !== id));

/** The browser only gives random identifiers to pages with https, which the network of a hospital may not have. */
export const createId = () =>
  [Date.now(), Math.random() * 2 ** 52].map((part) => Math.floor(part).toString(36)).join('-');

interface Named {
  display: string;
  uuid: string;
}

const sortByName = (items: Array<Named>) =>
  [...items].sort((first, second) => first.display.localeCompare(second.display, undefined, { numeric: true }));

export function usePlaces() {
  const { data, error } = useOpenmrsFetchAll<Named>(`${restBaseUrl}/location?v=custom:(uuid,display)`);
  return { data: data && sortByName(data), error };
}

export interface AppointmentService {
  durationMins?: number | null;
  name: string;
  uuid: string;
}

/** What patients can ask an appointment for. */
export function useServices() {
  const { data, error } = useSWR<FetchResponse<Array<AppointmentService>>, Error>(
    `${restBaseUrl}/appointmentService/all/default`,
    openmrsFetch,
  );
  return { data: data?.data, error };
}

/** The name of a person without a middle name comes with two blanks together. */
const inOneLine = (name: string) => name.replace(/\s+/g, ' ').trim();

/** The health staff whose name has what was typed. */
export function useProfessionals(search: string) {
  const { data, error, isLoading } = useSWR<
    FetchResponse<{ results: Array<{ identifier?: string; person?: Named | null; uuid: string }> }>,
    Error
  >(
    search
      ? `${restBaseUrl}/provider?q=${encodeURIComponent(search)}&limit=20&v=custom:(uuid,identifier,person:(uuid,display))`
      : null,
    openmrsFetch,
    { keepPreviousData: true },
  );
  const found = search ? data?.data?.results : undefined;
  const options = useMemo(
    () =>
      (found ?? [])
        .filter(({ person }) => person)
        .map(
          ({ identifier, person, uuid }): PickerOption => ({
            detail: identifier,
            name: inOneLine(person.display),
            uuid,
          }),
        ),
    [found],
  );
  return { error, isLoading, options };
}
