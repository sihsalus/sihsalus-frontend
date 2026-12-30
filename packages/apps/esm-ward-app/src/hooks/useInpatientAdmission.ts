import { restBaseUrl } from '@openmrs/esm-framework';
import { type InpatientAdmission } from '../types';
import { useEmrapiList } from './useEmrapiList';
import useWardLocation from './useWardLocation';

// prettier-ignore
const representation =
  'custom:(visit,' +
  'patient:(uuid,identifiers:(uuid,display,identifier,identifierType),voided,' +
  'person:(uuid,display,gender,age,birthdate,birthtime,preferredName,preferredAddress,dead,deathDate)),' +
  'encounterAssigningToCurrentInpatientLocation:(encounterDatetime),' +
  'currentInpatientRequest:(dispositionLocation,dispositionType,disposition:(uuid,display),dispositionEncounter:(uuid,display),dispositionObsGroup:(uuid,display),visit:(uuid),patient:(uuid)),' +
  'firstAdmissionOrTransferEncounter:(encounterDatetime),' +
  'currentInpatientLocation)';

export const getInpatientAdmissionsUrl = (criteria: Array<[string, string]>) =>
  `${restBaseUrl}/emrapi/inpatient/admission?${new URLSearchParams([...criteria, ['v', representation]])}`;

/**
 * fetches a list of inpatient admissions for the current ward location
 */
export function useInpatientAdmission() {
  const { location } = useWardLocation();

  return useEmrapiList<InpatientAdmission>(
    location?.uuid ? getInpatientAdmissionsUrl([['currentInpatientLocation', location.uuid]]) : null,
  );
}
