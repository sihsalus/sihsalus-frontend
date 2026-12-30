import { useAppContext } from '@openmrs/esm-framework';
import type { WardPatient, WardViewContext } from '../types';

/**
 * Whether a patient is already hospitalized, on this ward or on another one. Where the admissions could not be read,
 * their pending request is all that says it: only somebody who is in the hospital can be moved within it.
 */
export function useIsAdmitted() {
  const { wardPatientGroupDetails } = useAppContext<WardViewContext>('ward-view-context') ?? {};

  return ({ inpatientAdmission, inpatientRequest, patient }: WardPatient) =>
    Boolean(inpatientAdmission ?? wardPatientGroupDetails?.inpatientAdmissionsByPatientUuid.get(patient.uuid)) ||
    (!wardPatientGroupDetails?.areAdmissionsKnown && inpatientRequest?.dispositionType === 'TRANSFER');
}
