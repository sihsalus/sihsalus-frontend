/** @module @category API */
import { type FetchConfig, type FetchResponse, fhirBaseUrl, openmrsFetch } from '@openmrs/esm-api';
import { getSynchronizationItems } from '@openmrs/esm-offline';
import { toFhirAdministrativeGender } from '@openmrs/esm-utils';

export type CurrentPatient = fhir4.Patient | FetchResponse<fhir4.Patient>;

export interface CurrentPatientOptions {
  includeConfig?: boolean;
}

export interface PatientWithFullResponse extends CurrentPatientOptions {
  includeConfig: true;
}

export interface OnlyThePatient extends CurrentPatientOptions {
  includeConfig: false;
}

export type PatientUuid = string | null;

/**
 * Fetches a patient by their UUID from the FHIR API. This function first attempts
 * to fetch the patient from the server. If the server request fails and offline
 * patients are included, it will check for a matching patient in the offline
 * patient registration sync queue.
 *
 * @param patientUuid The UUID of the patient to fetch, or `null`.
 * @param fetchInit Optional fetch configuration options to pass to the request.
 * @param includeOfflinePatients Whether to include patients from the offline
 *   registration queue if the server request fails. Defaults to `true`.
 * @returns A Promise that resolves with the FHIR Patient object, or `null` if
 *   the patient UUID is null or the patient is not found.
 * @throws Rethrows any error from the server request if no offline patient is found.
 *
 * @example
 * ```ts
 * import { fetchCurrentPatient } from '@openmrs/esm-framework';
 * const patient = await fetchCurrentPatient('patient-uuid');
 * if (patient) {
 *   console.log('Patient name:', patient.name?.[0]?.text);
 * }
 * ```
 */
export async function fetchCurrentPatient(
  patientUuid: PatientUuid,
  fetchInit?: FetchConfig,
  includeOfflinePatients: boolean = true,
): Promise<fhir4.Patient | null> {
  if (patientUuid) {
    const [onlinePatientResult, offlinePatientResult] = await Promise.allSettled([
      openmrsFetch<fhir4.Patient>(`${fhirBaseUrl}/Patient/${patientUuid}`, fetchInit),
      includeOfflinePatients ? getOfflineRegistrationPatients() : Promise.resolve([]),
    ]);

    // The server remains authoritative when it returned a valid patient. A local
    // queue/session/storage failure must not turn an authorized online read into
    // a patient-chart failure.
    if (onlinePatientResult.status === 'fulfilled' && onlinePatientResult.value.ok) {
      return onlinePatientResult.value.data;
    }

    if (offlinePatientResult.status === 'fulfilled') {
      const queuedPatient = offlinePatientResult.value.find((patient) => patient.id === patientUuid);
      if (queuedPatient) return queuedPatient;
    }

    // Preserve the primary online error when neither source can provide a
    // patient. If the online request completed without one, surface the local
    // fallback failure instead of silently treating an unavailable queue as
    // empty.
    if (onlinePatientResult.status === 'rejected') {
      throw onlinePatientResult.reason;
    }

    if (offlinePatientResult.status === 'rejected') {
      throw offlinePatientResult.reason;
    }
  }

  return null;
}

type QueuedPatient = Omit<fhir4.Patient, 'resourceType' | 'gender'> & {
  resourceType?: string;
  gender?: string;
};

/** Reads patient-registration projections, including records queued before FHIR R4 normalization. */
export async function getOfflineRegistrationPatients(): Promise<fhir4.Patient[]> {
  const registrations = await getSynchronizationItems<{ fhirPatient?: QueuedPatient }>('patient-registration');
  return registrations.flatMap<fhir4.Patient>(({ fhirPatient }) => {
    if (!fhirPatient?.id || (fhirPatient.resourceType !== undefined && fhirPatient.resourceType !== 'Patient')) {
      return [];
    }
    return [{ ...fhirPatient, resourceType: 'Patient', gender: toFhirAdministrativeGender(fhirPatient.gender) }];
  });
}
