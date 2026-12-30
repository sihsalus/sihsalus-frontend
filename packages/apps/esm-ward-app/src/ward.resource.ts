import { type OpenmrsResource, openmrsFetch, type Patient, restBaseUrl, useSession } from '@openmrs/esm-framework';
import useEmrConfiguration, { type EmrApiConfigurationResponse } from './hooks/useEmrConfiguration';
import useWardLocation from './hooks/useWardLocation';
import type { BedDetail, Encounter, ObsPayload } from './types';

export function useCreateEncounter() {
  const { location } = useWardLocation();
  const { currentProvider } = useSession();
  const { emrConfiguration, isLoadingEmrConfiguration, errorFetchingEmrConfiguration } = useEmrConfiguration();

  const createEncounter = (
    patient: Patient,
    encounterType: OpenmrsResource,
    visitUuid: string,
    obs: ObsPayload[] = [],
  ) => {
    if (!location?.uuid) {
      return Promise.reject(new Error('An operational ward location is required'));
    }

    return openmrsFetch<Encounter>(`${restBaseUrl}/encounter`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
      },
      body: {
        patient: patient.uuid,
        encounterType: encounterType.uuid,
        location: location.uuid,
        encounterProviders: [
          {
            provider: currentProvider.uuid,
            encounterRole: emrConfiguration.clinicianEncounterRole?.uuid,
          },
        ],
        obs,
        visit: visitUuid,
      },
    });
  };

  return { createEncounter, emrConfiguration, isLoadingEmrConfiguration, errorFetchingEmrConfiguration };
}

/** Where a patient goes next, in the only shape in which EMRAPI finds it. */
export const getDispositionObs = (
  { dispositionConcept, dispositionSetConcept }: EmrApiConfigurationResponse['dispositionDescriptor'],
  { conceptCode }: EmrApiConfigurationResponse['dispositions'][number],
  details: Array<ObsPayload>,
): Array<ObsPayload> => [
  {
    concept: dispositionSetConcept.uuid,
    groupMembers: [{ concept: dispositionConcept.uuid, value: conceptCode }, ...details],
  },
];

export function deleteEncounter(encounterUuid: string) {
  return openmrsFetch(`${restBaseUrl}/encounter/${encounterUuid}`, {
    method: 'DELETE',
  });
}

export function assignPatientToBed(bedId: number, patientUuid: string, encounterUuid: string) {
  return openmrsFetch(`${restBaseUrl}/beds/${bedId}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
    },
    body: {
      patientUuid,
      encounterUuid,
    },
  });
}

/** Leaves free the bed of a patient, if they have one, in whatever ward it is. */
export async function freeBedOf(patientUuid: string) {
  const { data } = await openmrsFetch<{ results: Array<BedDetail> }>(`${restBaseUrl}/beds?patientUuid=${patientUuid}`);

  for (const { bedId } of data?.results ?? []) {
    await openmrsFetch(`${restBaseUrl}/beds/${bedId}?patientUuid=${patientUuid}`, { method: 'DELETE' });
  }
}
