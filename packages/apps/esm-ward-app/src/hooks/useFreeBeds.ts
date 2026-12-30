import { restBaseUrl, useFeatureFlag, useOpenmrsFetchAll } from '@openmrs/esm-framework';
import { isFreeBed } from '../beds/bed-status';
import type { AdmissionLocationFetchResponse } from '../types';

const bedsOfEveryWard = `${restBaseUrl}/admissionLocation?v=custom:(ward:(uuid),bedLayouts:(bedId,status,patients:(uuid)))`;

/** How many beds each ward has ready for a patient. It says nothing of a ward whose beds are not registered. */
export function useFreeBeds() {
  const isBedManagementModuleInstalled = useFeatureFlag('bedmanagement-module');
  const { data } = useOpenmrsFetchAll<AdmissionLocationFetchResponse>(
    isBedManagementModuleInstalled ? bedsOfEveryWard : null,
  );
  const freeBeds = new Map<string, number>();

  for (const { bedLayouts, ward } of data ?? []) {
    // A place that lost its bed stays in the list without it.
    const beds = (bedLayouts ?? []).filter(({ bedId }) => bedId);
    if (beds.length) {
      freeBeds.set(ward.uuid, beds.filter(isFreeBed).length);
    }
  }

  return freeBeds;
}
