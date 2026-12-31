import { restBaseUrl } from '@openmrs/esm-framework';
import { fetchAllRestResults } from '../pagination/fetch-all-rest-results';

const locationPageSize = 100;
const requestConcurrency = 4;
const locationRepresentation =
  'custom:(uuid,retired,parentLocation:(uuid,parentLocation:(uuid,parentLocation:(uuid,parentLocation:(uuid)))))';

interface HierarchicalLocation {
  uuid: string;
  retired?: boolean;
  parentLocation?: HierarchicalLocation;
}

interface ActiveVisitSearch {
  representation: string;
  pageSize: number;
  fromStartDate?: string;
}

function isLocationAtOrBelow(location: HierarchicalLocation | undefined, ancestorUuid: string): boolean {
  const seenUuids = new Set<string>();
  let currentLocation = location;

  while (currentLocation?.uuid && !seenUuids.has(currentLocation.uuid)) {
    if (currentLocation.uuid === ancestorUuid) {
      return true;
    }
    seenUuids.add(currentLocation.uuid);
    currentLocation = currentLocation.parentLocation;
  }

  return false;
}

async function getFacilityLocationUuids(facilityLocationUuid: string): Promise<Array<string>> {
  const searchParams = new URLSearchParams({
    limit: String(locationPageSize),
    tag: 'Visit Location',
    v: locationRepresentation,
  });
  const locations = await fetchAllRestResults<HierarchicalLocation>(`${restBaseUrl}/location?${searchParams}`, {
    cache: 'no-store',
  });
  const uuids = new Set([facilityLocationUuid]);
  for (const location of locations) {
    if (!location.retired && isLocationAtOrBelow(location, facilityLocationUuid)) {
      uuids.add(location.uuid);
    }
  }
  return [...uuids];
}

function getActiveVisitsForLocation<T extends { uuid: string }>(locationUuid: string, search: ActiveVisitSearch) {
  const searchParams = new URLSearchParams({
    includeInactive: 'false',
    limit: String(search.pageSize),
    location: locationUuid,
    v: search.representation,
  });
  if (search.fromStartDate) {
    searchParams.set('fromStartDate', search.fromStartDate);
  }
  return fetchAllRestResults<T>(`${restBaseUrl}/visit?${searchParams}`, { cache: 'no-store' });
}

async function mapWithConcurrency<T, R>(
  items: Array<T>,
  worker: (item: T) => Promise<R>,
  concurrency: number,
): Promise<Array<R>> {
  const results = new Array<R>(items.length);
  let nextIndex = 0;

  const runWorker = async () => {
    while (nextIndex < items.length) {
      const index = nextIndex;
      nextIndex += 1;
      const item = items[index];
      if (item !== undefined) {
        results[index] = await worker(item);
      }
    }
  };

  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, runWorker));
  return results;
}

/** Only publish a facility's visits after every exact location has been read successfully. */
export async function fetchFacilityActiveVisits<T extends { uuid: string }>(
  facilityLocationUuid: string,
  search: ActiveVisitSearch,
): Promise<Array<T>> {
  const locationUuids = await getFacilityLocationUuids(facilityLocationUuid);
  const visitsByLocation = await mapWithConcurrency(
    locationUuids,
    (locationUuid) => getActiveVisitsForLocation<T>(locationUuid, search),
    requestConcurrency,
  );
  const visitsByUuid = new Map<string, T>();
  for (const visits of visitsByLocation) {
    for (const visit of visits) {
      visitsByUuid.set(visit.uuid, visit);
    }
  }
  return [...visitsByUuid.values()];
}
