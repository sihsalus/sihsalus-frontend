import { type FetchResponse, openmrsFetch } from '@openmrs/esm-framework';
import { screen, within } from '@testing-library/react';
import { vi } from 'vitest';

type Body = Record<string, unknown>;

interface ServerBed {
  column: number;
  number: string;
  patients?: number;
  place?: string;
  row: number;
  status: string;
  tags: Array<{ tag: string; uuid: string }>;
  type: string;
  uuid: string;
  /** None when the server refused the position of a bed after having saved it. */
  ward?: string;
}

interface Hospital {
  beds: Array<ServerBed>;
  tags: Array<{ name: string; uuid: string }>;
  types: Array<{ description: string | null; displayName: string; name: string; uuid: string }>;
  wards: Array<{ display: string; uuid: string }>;
}

const syntheticHospital: Hospital = {
  beds: [
    {
      uuid: 'm-01',
      column: 1,
      number: 'M-01',
      row: 1,
      status: 'AVAILABLE',
      tags: [{ uuid: 'link', tag: 'oxygen' }],
      type: 'standard',
      ward: 'men',
    },
    {
      uuid: 'm-02',
      column: 2,
      number: 'M-02',
      patients: 1,
      row: 1,
      status: 'OCCUPIED',
      tags: [],
      type: 'standard',
      ward: 'men',
    },
    { uuid: 'm-10', column: 5, number: 'M-10', row: 1, status: 'CLEANING', tags: [], type: 'electric', ward: 'men' },
    // Somebody marked it by hand, and there is nobody in it.
    {
      uuid: 'w-01',
      column: 1,
      number: 'W-01',
      place: 'Delivery room',
      row: 1,
      status: 'OCCUPIED',
      tags: [],
      type: 'standard',
      ward: 'women',
    },
  ],
  tags: [
    { uuid: 'window', name: 'Next to the window' },
    { uuid: 'oxygen', name: 'With oxígeno' },
  ],
  types: [
    { uuid: 'standard', description: null, displayName: 'Standard', name: 'Standard bed' },
    { uuid: 'electric', description: 'With a remote control', displayName: 'Electric', name: 'Electric bed' },
    { uuid: 'crib', description: null, displayName: 'Crib', name: 'Crib' },
  ],
  wards: [
    { uuid: 'women', display: 'Women' },
    { uuid: 'men', display: 'Men' },
    { uuid: 'babies', display: 'Newborns' },
  ],
};

/** A hospital in memory that answers, and refuses, what the bed management module of OpenMRS does. */
export function startBedServer(changes: Partial<Hospital> = {}) {
  const hospital = structuredClone({ ...syntheticHospital, ...changes });
  const sent: Array<{ body?: Body; request: string }> = [];
  /** The kinds of records that the server does not let anybody change for now. */
  const refused = new Set<string>();
  let created = 0;

  const readWards = () =>
    hospital.wards.map((ward) => ({
      bedLayouts: [
        ...hospital.beds
          .filter((bed) => bed.ward === ward.uuid)
          .map((bed) => ({
            bedNumber: bed.number,
            bedTagMaps: bed.tags.map(({ tag, uuid }) => ({
              uuid,
              bedTag: hospital.tags.find((item) => item.uuid === tag) ?? { uuid: tag, name: 'Removed tag' },
            })),
            bedType: hospital.types.find(({ uuid }) => uuid === bed.type),
            bedUuid: bed.uuid,
            columnNumber: bed.column,
            location: bed.place ?? ward.display,
            patients: Array.from({ length: bed.patients ?? 0 }, () => ({ uuid: 'patient' })),
            rowNumber: bed.row,
            status: bed.status,
          })),
        // The position that a bed left.
        {
          bedNumber: null,
          bedTagMaps: null,
          bedType: null,
          bedUuid: null,
          columnNumber: 9,
          location: ward.display,
          patients: [],
          rowNumber: 1,
          status: null,
        },
      ],
      ward,
    }));

  const saveBed = (uuid: string | undefined, body: Body) => {
    const type = hospital.types.find(({ name }) => name === body.bedType);
    if (!type || String(body.bedNumber).length > 10) {
      throw new Error('[Invalid bed]');
    }
    let bed = hospital.beds.find((item) => item.uuid === uuid);
    if (!bed) {
      created += 1;
      bed = { uuid: `new-${created}`, column: 0, number: '', row: 0, status: 'AVAILABLE', tags: [], type: '' };
      hospital.beds.push(bed);
    }
    Object.assign(bed, { number: body.bedNumber, status: body.status ?? bed.status, type: type.uuid });
    if (body.locationUuid) {
      const position = { column: body.column, row: body.row, ward: body.locationUuid };
      const isTaken = hospital.beds.some(
        (other) => other.ward === position.ward && other.row === position.row && other.column === position.column,
      );
      if (isTaken) {
        throw new Error('[A bed is already assigned to the given row & column]');
      }
      Object.assign(bed, position);
    }
    return { uuid: bed.uuid };
  };

  const saveTagOfBed = (body: Body) => {
    const { bed, bedTag } = body as { bed: { uuid: string }; bedTag: { uuid: string } };
    const { tags } = hospital.beds.find(({ uuid }) => uuid === bed.uuid);
    if (tags.some(({ tag }) => tag === bedTag.uuid)) {
      throw new Error('[Tag Already Present For Bed]');
    }
    tags.push({ uuid: `${bed.uuid}-${bedTag.uuid}`, tag: bedTag.uuid });
    return {};
  };

  const saveNamed = (items: Array<{ uuid: string }>, uuid: string | undefined, body: Body) => {
    let item = items.find((current) => current.uuid === uuid);
    if (!item) {
      created += 1;
      item = { uuid: `new-${created}` };
      items.push(item);
    }
    return Object.assign(item, body);
  };

  const remove = (resource: string, uuid: string) => {
    if (resource === 'bed' && hospital.beds.some((bed) => bed.uuid === uuid && bed.status === 'OCCUPIED')) {
      throw new Error('[Cannot perform action on an occupied bed]');
    }
    if (resource === 'bedtype' && hospital.beds.some(({ type }) => type === uuid)) {
      throw new Error('[could not execute statement]');
    }
    const isOther = (item: { uuid: string }) => item.uuid !== uuid;
    if (resource === 'bedTagMap') {
      for (const bed of hospital.beds) {
        bed.tags = bed.tags.filter(isOther);
      }
    } else {
      const list = ({ bed: 'beds', bedTag: 'tags', bedtype: 'types' } as const)[resource];
      Object.assign(hospital, { [list]: hospital[list].filter(isOther) });
    }
    return null;
  };

  const answer = (method: string, resource: string, uuid: string | undefined, body: Body) => {
    if (method === 'DELETE') {
      return remove(resource, uuid);
    }
    if (method === 'POST') {
      return {
        bed: () => saveBed(uuid, body),
        bedTag: () => saveNamed(hospital.tags, uuid, body),
        bedTagMap: () => saveTagOfBed(body),
        bedtype: () => saveNamed(hospital.types, uuid, body),
      }[resource]();
    }
    return structuredClone({
      results: { admissionLocation: readWards, bedTag: () => hospital.tags, bedtype: () => hospital.types }[resource](),
    });
  };

  vi.mocked(openmrsFetch).mockImplementation(async (url, { body, method = 'GET' } = {}) => {
    const path = url.replace('/ws/rest/v1/', '').split('?')[0];
    const [resource, uuid] = path.split('/');
    const values = body as Body | undefined;
    if (method !== 'GET') {
      sent.push({ ...(values ? { body: values } : {}), request: `${method} ${path}` });
      if (refused.has(resource)) {
        throw new Error('Synthetic failure');
      }
    }
    return { data: answer(method, resource, uuid, values) } as FetchResponse;
  });

  return { hospital, refused, sent };
}

/** The texts of a list, row by row and without its header. */
export const readRows = () =>
  screen
    .getAllByRole('row')
    .slice(1)
    .map((row) =>
      within(row)
        .getAllByRole('cell')
        .map(({ textContent }) => textContent),
    );

/** What the framework gives to every panel. */
export const getPanelProps = () => ({
  closeWorkspace: vi.fn().mockResolvedValue(true),
  groupProps: null,
  isRootWorkspace: true,
  launchChildWorkspace: vi.fn().mockResolvedValue(true),
  showActionMenu: false,
  windowName: 'bed-management-window',
  windowProps: null,
  workspaceName: 'synthetic-workspace',
});
