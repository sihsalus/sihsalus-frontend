import type { InpatientRequest } from '../types';
import { useEmrapiList } from './useEmrapiList';
import { getInpatientRequestsUrl } from './useInpatientRequest';

/**
 * fetches a list of pending inpatient requests (in any location) for the given patients
 */
export function useInpatientRequestByPatients(patientUuids: string[]) {
  const { data, ...rest } = useEmrapiList<InpatientRequest>(
    patientUuids?.length > 0 ? getInpatientRequestsUrl({ patients: patientUuids.join(',') }) : null,
  );

  return { inpatientRequests: data, ...rest };
}
