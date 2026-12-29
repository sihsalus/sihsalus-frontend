import { openmrsFetch, restBaseUrl, useOpenmrsFetchAll } from '@openmrs/esm-framework';

import type { MaternalEncounter } from '../utils/pregnancy-episode-utils';

const observation = 'uuid,display,obsDatetime,concept:(uuid,display),value:(uuid,display)';
const representation = `custom:(uuid,encounterDatetime,form:(uuid,name,display),obs:(${observation},groupMembers:(${observation},groupMembers:(${observation}))))`;

/**
 * Every encounter of a type with its recorded answers. Readers that need the
 * same type share one request, because they ask for the same address.
 */
export function useMaternalEncounters(patientUuid: string, encounterTypeUuid?: string) {
  const url =
    patientUuid && encounterTypeUuid
      ? `${restBaseUrl}/encounter?patient=${patientUuid}&encounterType=${encounterTypeUuid}&v=${representation}`
      : null;

  return useOpenmrsFetchAll<MaternalEncounter>(url, {
    fetcher: openmrsFetch,
    // The records of one patient are never shown while those of another are loading.
    swrInfiniteConfig: { keepPreviousData: false },
  });
}
