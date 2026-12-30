import { openmrsFetch, restBaseUrl } from '@openmrs/esm-framework';
import useSWR from 'swr';
import { type BedDetail } from '../types';

export function useAssignedBedByPatient(patientUuid: string | null) {
  const url = patientUuid ? `${restBaseUrl}/beds?patientUuid=${patientUuid}` : null;

  return useSWR<{ data: { results: Array<BedDetail> } }, Error>(url, openmrsFetch);
}
