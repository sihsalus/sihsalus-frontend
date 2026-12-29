import { type FetchResponse, openmrsFetch, restBaseUrl } from '@openmrs/esm-framework';
import { toSearchText } from '@openmrs/esm-patient-common-lib';
import { useCallback, useMemo } from 'react';
import useSWR, { useSWRConfig } from 'swr';

export interface BedType {
  description?: string | null;
  displayName: string;
  name: string;
  uuid: string;
}

export interface BedTag {
  name: string;
  uuid: string;
}

export interface Bed {
  column: number;
  /** Somebody is in it. The status alone does not say it, because it can also be set by hand. */
  hasPatient: boolean;
  number: string;
  /** The exact place, which may be a room of the ward. */
  place: string;
  row: number;
  status: string;
  tags: Array<BedTag & { linkUuid: string }>;
  type?: BedType | null;
  uuid: string;
  ward: { name: string; uuid: string };
}

export interface Ward {
  beds: Array<Bed>;
  name: string;
  uuid: string;
}

interface WardsAnswer {
  results: Array<{
    bedLayouts: Array<{
      bedNumber: string;
      bedTagMaps: Array<{ bedTag: BedTag; uuid: string }> | null;
      bedType: BedType | null;
      /** Null in a position that a bed left. */
      bedUuid: string | null;
      columnNumber: number;
      location: string;
      patients: Array<{ uuid: string }>;
      rowNumber: number;
      status: string;
    }>;
    ward: { display: string; uuid: string };
  }>;
}

interface NamedAnswer<Item> {
  results: Array<Item>;
}

/** The limits of the server, which refuses anything longer. */
export const bedNumberLength = 10;
export const shortNameLength = 10;
export const nameLength = 255;

// Without the names of the patients: this module only has to know whether a bed is empty.
const wardsUrl = `${restBaseUrl}/admissionLocation?v=custom:(ward:(uuid,display),bedLayouts:(rowNumber,columnNumber,bedNumber,bedUuid,status,location,patients:(uuid),bedType:(uuid,name,displayName),bedTagMaps:(uuid,bedTag:(uuid,name))))`;
const typesUrl = `${restBaseUrl}/bedtype`;
const tagsUrl = `${restBaseUrl}/bedTag`;

const compareTexts = (first: string, second: string) =>
  first.localeCompare(second, undefined, { numeric: true, sensitivity: 'base' });

const readNames = <Item extends { name: string }>({ results }: NamedAnswer<Item>) =>
  [...results].sort((first, second) => compareTexts(first.name, second.name));

const readWards = ({ results }: WardsAnswer): Array<Ward> =>
  results
    .map(({ bedLayouts, ward: { display: name, uuid } }) => ({
      beds: bedLayouts
        .flatMap((layout) =>
          layout.bedUuid
            ? [
                {
                  column: layout.columnNumber,
                  hasPatient: layout.patients.length > 0,
                  number: layout.bedNumber,
                  place: layout.location,
                  row: layout.rowNumber,
                  status: layout.patients.length ? 'OCCUPIED' : layout.status,
                  tags: (layout.bedTagMaps ?? [])
                    .map(({ bedTag, uuid: linkUuid }) => ({ ...bedTag, linkUuid }))
                    .sort((first, second) => compareTexts(first.name, second.name)),
                  type: layout.bedType,
                  uuid: layout.bedUuid,
                  ward: { name, uuid },
                },
              ]
            : [],
        )
        .sort((first, second) => compareTexts(first.number, second.number)),
      name,
      uuid,
    }))
    .sort((first, second) => compareTexts(first.name, second.name));

function useServerData<Answer, Data>(url: string, read: (answer: Answer) => Data) {
  const { data: response, error, isLoading, mutate } = useSWR<FetchResponse<Answer>, Error>(url, openmrsFetch);
  const data = useMemo(() => (response ? read(response.data) : undefined), [read, response]);
  /** What the server has now, because somebody else may have changed it since the page was opened. */
  const readAgain = useCallback(
    async () => read((await mutate(openmrsFetch<Answer>(url), { revalidate: false })).data),
    [mutate, read, url],
  );

  return { data, error: response ? undefined : error, isLoading, readAgain };
}

/** Every ward for inpatients, with its beds in the order of their numbers. */
export const useWards = () => useServerData<WardsAnswer, Array<Ward>>(wardsUrl, readWards);
export const useBedTypes = () => useServerData<NamedAnswer<BedType>, Array<BedType>>(typesUrl, readNames);
export const useBedTags = () => useServerData<NamedAnswer<BedTag>, Array<BedTag>>(tagsUrl, readNames);

/** Reads again everything that the module shows. */
export function useRefreshBeds() {
  const { mutate } = useSWRConfig();
  return useCallback(
    () => mutate((key) => typeof key === 'string' && [wardsUrl, typesUrl, tagsUrl].includes(key)),
    [mutate],
  );
}

export const findBed = (wards: Array<Ward>, bedUuid?: string) =>
  wards.flatMap(({ beds }) => beds).find(({ uuid }) => uuid === bedUuid);

export const isNumberTaken = (beds: Array<Bed>, number: string, bedUuid?: string) =>
  beds.some((bed) => bed.uuid !== bedUuid && toSearchText(bed.number) === toSearchText(number));

export const isNameTaken = (items: Array<BedTag>, name: string, uuid?: string) =>
  items.some((item) => item.uuid !== uuid && toSearchText(item.name) === toSearchText(name));

/** The first free number after another one, written the same way: after V-09 comes V-10. */
export function getNextNumber(number: string, beds: Array<Bed>): string {
  let start = number.length;
  while (start > 0 && number[start - 1] >= '0' && number[start - 1] <= '9') {
    start -= 1;
  }
  const digits = number.slice(start);
  if (!digits) {
    return '';
  }

  let next: string;
  let value = Number(digits);
  do {
    value += 1;
    next = number.slice(0, start) + String(value).padStart(digits.length, '0');
  } while (isNumberTaken(beds, next));

  return next.length > bedNumberLength ? '' : next;
}

/**
 * The server keeps a row and a column for each bed, and refuses two beds in the same ones after having saved
 * the second without its ward. No page shows them, so the next free ones are used.
 */
const getFreePosition = ({ beds }: Ward) => ({
  column: Math.max(0, ...beds.filter(({ row }) => row === 1).map(({ column }) => column)) + 1,
  row: 1,
});

const post = <Saved>(path: string, body: Record<string, unknown>) =>
  openmrsFetch<Saved>(`${restBaseUrl}/${path}`, {
    body,
    headers: { 'Content-Type': 'application/json' },
    method: 'POST',
  });

const remove = (path: string) => openmrsFetch(`${restBaseUrl}/${path}`, { method: 'DELETE' });

const getPath = (resource: string, uuid?: string) => (uuid ? `${resource}/${uuid}` : resource);

interface BedChange {
  number: string;
  /** Only when it changes: the server takes any status that it receives. */
  status?: string;
  type: BedType;
  ward: Ward;
}

/** Adds a bed, or changes the one it receives, and answers with its identifier. */
export async function saveBed({ number, status, type, ward }: BedChange, bed?: Bed): Promise<string> {
  const { data } = await post<{ uuid: string }>(getPath('bed', bed?.uuid), {
    bedNumber: number,
    // The server looks for the type by its name.
    bedType: type.name,
    ...(status ? { status } : {}),
    ...(bed?.ward.uuid === ward.uuid ? {} : { ...getFreePosition(ward), locationUuid: ward.uuid }),
  });
  return data.uuid;
}

/** Leaves a bed with the chosen tags. */
export const saveTagsOfBed = (bedUuid: string, tagUuids: Array<string>, current: Bed['tags']) =>
  Promise.all([
    ...current.filter(({ uuid }) => !tagUuids.includes(uuid)).map(({ linkUuid }) => remove(`bedTagMap/${linkUuid}`)),
    ...tagUuids
      .filter((tagUuid) => !current.some(({ uuid }) => uuid === tagUuid))
      .map((tagUuid) => post('bedTagMap', { bed: { uuid: bedUuid }, bedTag: { uuid: tagUuid } })),
  ]);

export async function saveBedType(type: Omit<BedType, 'uuid'>, uuid?: string): Promise<BedType> {
  const { data } = await post<BedType>(getPath('bedtype', uuid), { ...type });
  return data;
}

export const saveBedTag = (name: string, uuid?: string) => post<BedTag>(getPath('bedTag', uuid), { name });

export const removeBed = (uuid: string) => remove(`bed/${uuid}`);
export const removeBedType = (uuid: string) => remove(`bedtype/${uuid}`);

/** A tag that is removed would stay for ever in the beds that have it, so they lose it first. */
export async function removeBedTag(uuid: string, wards: Array<Ward>) {
  const links = wards.flatMap(({ beds }) => beds.flatMap(({ tags }) => tags)).filter((tag) => tag.uuid === uuid);
  await Promise.all(links.map(({ linkUuid }) => remove(`bedTagMap/${linkUuid}`)));
  await remove(`bedTag/${uuid}`);
}
