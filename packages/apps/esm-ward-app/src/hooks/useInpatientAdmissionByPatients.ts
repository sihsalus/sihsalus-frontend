import { type InpatientAdmission } from '../types';
import { useEmrapiList } from './useEmrapiList';
import { getInpatientAdmissionsUrl } from './useInpatientAdmission';

/**
 * fetches a list of inpatient admissions (in any location) for the given patients
 */
export function useInpatientAdmissionByPatients(patientUuids: string[]) {
  return useEmrapiList<InpatientAdmission>(
    patientUuids?.length > 0 ? getInpatientAdmissionsUrl(patientUuids.map((uuid) => ['patients', uuid])) : null,
  );
}
