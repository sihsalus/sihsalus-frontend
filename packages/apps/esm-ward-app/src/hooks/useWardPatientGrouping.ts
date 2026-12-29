import { useCallback, useMemo } from 'react';
import { createAndGetWardPatientGrouping } from '../ward-view/ward-view.resource';
import { useAdmissionLocation } from './useAdmissionLocation';
import { useInpatientAdmission } from './useInpatientAdmission';
import { useInpatientAdmissionByPatients } from './useInpatientAdmissionByPatients';
import { useInpatientRequest } from './useInpatientRequest';
import useWardLocation from './useWardLocation';

/**
 * Who is in the ward, in which bed, and who is expected in it. When one of the lists cannot be read, its error comes
 * together with what is known from the others.
 */
export function useWardPatientGrouping() {
  const { isLoadingLocation, location: currentLocation } = useWardLocation();
  const {
    admissionLocation,
    error: bedsFailure,
    isLoading: isLoadingBeds,
    mutate: refreshBeds,
  } = useAdmissionLocation();
  const {
    data: inpatientAdmissions,
    error: admissionsFailure,
    isLoading: isLoadingAdmissions,
    mutate: refreshAdmissions,
  } = useInpatientAdmission();
  const {
    inpatientRequests,
    error: requestsFailure,
    isLoading: isLoadingRequests,
    mutate: refreshRequests,
  } = useInpatientRequest();
  const isLoading = isLoadingLocation || isLoadingBeds || isLoadingAdmissions || isLoadingRequests;

  // patients that are not admitted in the current ward, whose current location we still need to know because they:
  // - have a pending admission request to the current ward, or
  // - have a bed assignment in current ward but somehow not admitted (edge case)
  const patientsNotInCurrentWard = useMemo(() => {
    if (isLoading || !inpatientAdmissions) {
      return [];
    }

    const uuids = new Set<string>();
    for (const { patients } of admissionLocation?.bedLayouts ?? []) {
      for (const patient of patients ?? []) {
        if (patient?.uuid) {
          uuids.add(patient.uuid);
        }
      }
    }
    for (const { patient } of inpatientRequests ?? []) {
      uuids.add(patient.uuid);
    }
    for (const { patient } of inpatientAdmissions) {
      uuids.delete(patient.uuid);
    }

    return Array.from(uuids);
  }, [admissionLocation, inpatientAdmissions, inpatientRequests, isLoading]);

  const {
    data: inpatientAdmissionsAtOtherLocations,
    error: admissionsElsewhereFailure,
    mutate: refreshAdmissionsElsewhere,
  } = useInpatientAdmissionByPatients(patientsNotInCurrentWard);

  // Without both lists nobody can say that a patient has no admission
  const areAdmissionsKnown =
    !isLoading &&
    Boolean(inpatientAdmissions) &&
    (!patientsNotInCurrentWard.length || Boolean(inpatientAdmissionsAtOtherLocations));

  const grouping = useMemo(
    () =>
      createAndGetWardPatientGrouping(
        inpatientAdmissions,
        admissionLocation,
        inpatientRequests,
        inpatientAdmissionsAtOtherLocations,
        currentLocation,
      ),
    [admissionLocation, inpatientAdmissions, inpatientRequests, inpatientAdmissionsAtOtherLocations, currentLocation],
  );

  const mutate = useCallback(async () => {
    await Promise.all([refreshBeds(), refreshAdmissions(), refreshRequests(), refreshAdmissionsElsewhere()]);
  }, [refreshAdmissions, refreshAdmissionsElsewhere, refreshBeds, refreshRequests]);

  return useMemo(
    () => ({
      ...grouping,
      admissionsFailure: admissionsFailure ?? admissionsElsewhereFailure,
      areAdmissionsKnown,
      areBedsKnown: Boolean(admissionLocation),
      arePatientsKnown: Boolean(inpatientAdmissions),
      bedsFailure,
      inpatientRequests,
      isLoading,
      mutate,
      requestsFailure,
    }),
    [
      admissionLocation,
      admissionsElsewhereFailure,
      admissionsFailure,
      areAdmissionsKnown,
      bedsFailure,
      grouping,
      inpatientAdmissions,
      inpatientRequests,
      isLoading,
      mutate,
      requestsFailure,
    ],
  );
}
