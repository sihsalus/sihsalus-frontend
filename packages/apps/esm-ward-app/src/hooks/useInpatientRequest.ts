import { restBaseUrl } from '@openmrs/esm-framework';
import type { InpatientRequest } from '../types';
import { useEmrapiList } from './useEmrapiList';
import useWardLocation from './useWardLocation';

// prettier-ignore
const representation =
  'custom:(' +
  'dispositionLocation,' +
  'dispositionType,' +
  'disposition,' +
  'dispositionEncounter:(uuid,encounterDatetime,location:(uuid,display),' +
  'encounterProviders:(uuid,provider:(uuid,person:(uuid,display)))),' +
  'patient:(uuid,identifiers,voided,' +
  'person:(uuid,display,gender,age,birthdate,birthtime,preferredName,preferredAddress,dead,deathDate)),' +
  'dispositionObsGroup,' +
  'visit)';

export const getInpatientRequestsUrl = (criteria: Record<string, string>) =>
  `${restBaseUrl}/emrapi/inpatient/request?${new URLSearchParams({
    dispositionType: 'ADMIT,TRANSFER',
    ...criteria,
    v: representation,
  })}`;

/**
 * fetches a list of pending inpatient requests for the current ward location
 */
export function useInpatientRequest() {
  const { location } = useWardLocation();
  const { data, ...rest } = useEmrapiList<InpatientRequest>(
    location?.uuid ? getInpatientRequestsUrl({ dispositionLocation: location.uuid }) : null,
  );

  return { inpatientRequests: data, ...rest };
}
