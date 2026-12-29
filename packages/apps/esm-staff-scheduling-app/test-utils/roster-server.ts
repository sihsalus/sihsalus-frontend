import { type FetchResponse, openmrsFetch, useOpenmrsFetchAll, useSession } from '@openmrs/esm-framework';
import { screen } from '@testing-library/react';
import useSWR from 'swr';
import { vi } from 'vitest';
import { type RoomHours, type Shift, type ShiftKind, shiftKinds } from '../src/roster';

interface ServerSetting {
  property: string;
  uuid: string;
  value: string | null;
}

export const people = {
  ana: 'Ana Coquinche Noa',
  luis: 'Luis Tapullima Inuma',
  rosa: 'Rosa Quispe Huanca',
};

type Person = keyof typeof people;

const places = {
  emergency: 'UPSS - EMERGENCIA',
  office: 'Consultorio 2',
  ward: 'UPSS - HOSPITALIZACIÓN',
};

const services = [
  { uuid: 'medicine', durationMins: 30, name: 'Medicina General' },
  { uuid: 'dentistry', durationMins: null, name: 'Odontología' },
];

let madeShifts = 0;

/** A published shift of the morning, in the office, unless something else is said. */
export function makeShift(person: Person, date: string, changes: Partial<Shift> = {}): Shift {
  madeShifts += 1;
  const kind: ShiftKind = changes.kind ?? 'morning';
  return {
    id: `shift-${madeShifts}`,
    capacityPerSlot: 1,
    date,
    endTime: shiftKinds[kind].endTime,
    kind,
    locationName: places.office,
    locationUuid: 'office',
    providerName: people[person],
    providerUuid: person,
    serviceName: '',
    serviceUuid: '',
    slotMinutes: 20,
    startTime: shiftKinds[kind].startTime,
    status: 'published',
    ...changes,
  };
}

export const makeRoom = (changes: Partial<RoomHours> = {}): RoomHours => ({
  id: 'office-hours',
  active: true,
  daysOfWeek: [1, 2, 3, 4, 5],
  endTime: '19:00',
  locationName: places.office,
  locationUuid: 'office',
  startTime: '07:00',
  ...changes,
});

/** The settings of the server with the shifts of each person, in the months that they are for. */
const toSettings = (shifts: Array<Shift>) => {
  const values = new Map<string, Array<Shift>>();
  for (const shift of shifts) {
    const property = `sihsalus.staffScheduling.${shift.date.slice(0, 7)}.${shift.providerUuid}`;
    values.set(property, [...(values.get(property) ?? []), shift]);
  }
  return Array.from(values, ([property, saved]) => [property, { shifts: saved }] as const);
};

interface Records {
  /** Where everything was together, before each person and month had their own setting. */
  former?: { resourceAvailabilities?: Array<RoomHours>; shifts?: Array<Partial<Shift>> };
  rooms?: Array<RoomHours>;
  shifts?: Array<Shift>;
}

/** The settings of an OpenMRS in memory, with the places, the services and the staff that the roster names. */
export function startRosterServer({ former, rooms, shifts = [] }: Records = {}) {
  const settings: Array<ServerSetting> = [];
  const sent: Array<string> = [];
  /** The parts of the addresses that the server does not let anybody change for now. */
  const refused = new Set<string>();

  const write = (property: string, value: string) => {
    const setting = settings.find((item) => item.property === property);
    if (setting) {
      setting.value = value;
    } else {
      settings.push({ uuid: `setting-${settings.length + 1}`, property, value });
    }
  };
  /** What a setting has in the server right now. */
  const read = (property: string): { resourceAvailabilities?: Array<RoomHours>; shifts?: Array<Shift> } => {
    const setting = settings.find((item) => item.property === `sihsalus.staffScheduling.${property}`);
    return setting && JSON.parse(setting.value);
  };

  for (const [property, value] of toSettings(shifts)) {
    write(property, JSON.stringify(value));
  }
  if (rooms) {
    write('sihsalus.staffScheduling.rooms', JSON.stringify({ resourceAvailabilities: rooms }));
  }
  if (former) {
    write('sihsalus.staffScheduling.roster', JSON.stringify(former));
  }

  const save = (uuid: string | undefined, { property, value }: { property?: string; value: string }) => {
    const setting = settings.find((item) => (uuid ? item.uuid === uuid : item.property === property));
    if (Boolean(setting) !== Boolean(uuid)) {
      throw new Error(uuid ? '[Object with given uuid does not exist]' : '[Duplicate entry for key PRIMARY]');
    }
    const name = setting?.property ?? property;
    if ([...refused].some((part) => name.includes(part))) {
      throw new Error('Synthetic failure');
    }
    write(name, value);
    sent.push(name.replace('sihsalus.staffScheduling.', ''));
    return {};
  };

  const answer = (path: string, search: string) => {
    const query = search.toLowerCase();
    if (path.startsWith('systemsetting')) {
      // The server looks for the settings whose names start like this.
      return { results: settings.filter(({ property }) => property.toLowerCase().startsWith(query)) };
    }
    if (path === 'location') {
      return { results: Object.entries(places).map(([uuid, display]) => ({ uuid, display })) };
    }
    if (path === 'provider') {
      return {
        results: [
          ...Object.entries(people).map(([uuid, display]) => ({ uuid, identifier: `${uuid}-1`, person: { display } })),
          // An account that belongs to nobody.
          { uuid: 'system', identifier: 'rosa-system', person: null },
        ].filter(({ identifier, person }) => `${identifier} ${person?.display}`.toLowerCase().includes(query)),
      };
    }
    return services;
  };

  vi.mocked(openmrsFetch).mockImplementation(async (url, { body, method = 'GET' } = {}) => {
    const { pathname, searchParams } = new URL(url, 'http://localhost');
    const path = pathname.replace('/ws/rest/v1/', '');
    const data =
      method === 'POST'
        ? save(path.split('/')[1], body as unknown as { property?: string; value: string })
        : structuredClone(answer(path, searchParams.get('q') ?? ''));
    return { data } as FetchResponse;
  });
  vi.mocked(useOpenmrsFetchAll).mockImplementation(useWholeAnswer as unknown as typeof useOpenmrsFetchAll);
  vi.mocked(useSession).mockReturnValue({
    authenticated: true,
    sessionId: 'synthetic-session',
    sessionLocation: { uuid: 'hospital', display: 'Synthetic hospital', links: [] },
  });

  return { read, refused, sent, settings, write };
}

/** The real hook reads the server without the stand-in of these tests. */
function useWholeAnswer(url: string | null) {
  const { data, error, isLoading, mutate } = useSWR<FetchResponse<{ results: Array<unknown> }>, Error>(
    url,
    openmrsFetch,
  );
  return { data: data?.data.results, error, hasMore: false, isLoading, mutate };
}

/** The texts of each row of the table in sight, without its header. */
export const readRows = () =>
  screen
    .getAllByRole('row')
    .slice(1)
    .map((row) => Array.from(row.children, ({ textContent }) => textContent.replace(/\s+/g, ' ').trim()));

export const getPanelProps = () => ({
  closeWorkspace: vi.fn().mockResolvedValue(true),
  groupProps: null,
  isRootWorkspace: true,
  launchChildWorkspace: vi.fn().mockResolvedValue(true),
  showActionMenu: false,
  windowName: 'staff-scheduling-window',
  windowProps: null,
  workspaceName: 'synthetic-workspace',
});
