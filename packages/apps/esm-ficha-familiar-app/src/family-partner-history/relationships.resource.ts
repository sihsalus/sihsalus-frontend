import type { FetchResponse } from '@openmrs/esm-framework';
import { openmrsFetch, restBaseUrl } from '@openmrs/esm-framework';
import { useMemo } from 'react';
import useSWR from 'swr';

import type { RelationshipDirection } from '../relationships/relationship.resources';

interface Person {
  age: number | null;
  birthdate?: string | null;
  birthdateEstimated?: boolean;
  causeOfDeath?: { display: string } | null;
  dead: boolean;
  display: string;
  isPatient?: boolean;
  uuid: string;
}

export interface Relationship {
  endDate?: string | null;
  personA: Person;
  personB: Person;
  relationshipType: {
    aIsToB: string;
    bIsToA: string;
    uuid: string;
    weight?: number | null;
  };
  uuid: string;
}

export interface Relative {
  uuid: string;
  /** Age in years, or the one at death. */
  age: number | null;
  birthdate: string | null;
  birthdateEstimated: boolean;
  causeOfDeath: string | null;
  /** Consanguinity degree from the relationship type weight (0 = no consanguinity). */
  consanguinityDegree: number;
  dead: boolean;
  direction: RelationshipDirection;
  /** When the relationship ended. */
  endDate: string | null;
  /** Whether the relative is a Patient (has a clinical record) or only a Person. */
  isPatient: boolean;
  name: string;
  /**
   * UUID usable against patient-only APIs. Null when the relative is a plain Person —
   * their uuid must never be sent to patient endpoints as if it were a patient's.
   */
  patientUuid: string | null;
  relationshipType: string;
  relationshipTypeUUID: string;
  relativeUuid: string;
}

interface ObservationBundle {
  entry?: Array<{ resource?: { valueCodeableConcept?: { text?: string } } }>;
}

/** The coded answers that a patient has to a question, without repeating any. */
export const useCodedAnswers = (patientUuid: string | null, conceptUuid: string) => {
  // Observations are a patient-only resource: skip the query entirely when the person
  // has no patient record (patientUuid is null for plain Persons).
  const { data, error } = useSWR<FetchResponse<ObservationBundle>, Error>(
    patientUuid && conceptUuid
      ? `/ws/fhir2/R4/Observation?subject:Patient=${patientUuid}&code=${conceptUuid}&_summary=data&_sort=-date&_count=100`
      : null,
    openmrsFetch,
  );
  const answers = data?.data?.entry?.map(({ resource }) => resource?.valueCodeableConcept?.text) ?? [];

  return { answers: [...new Set(answers.filter(Boolean))], error };
};

const person = '(uuid,age,birthdate,birthdateEstimated,display,dead,causeOfDeath:(display),isPatient)';

/** Everybody who is related to a patient. */
export function usePatientRelationships(patientUuid: string) {
  // `isPatient` distinguishes a Patient from a plain Person; the relationship type
  // `weight` carries the consanguinity degree (sihsalus-content convention).
  const { data, error, isValidating, mutate } = useSWR<FetchResponse<{ results: Array<Relationship> }>, Error>(
    patientUuid
      ? `${restBaseUrl}/relationship?person=${patientUuid}&v=custom:(uuid,endDate,personA:${person},personB:${person},relationshipType:(uuid,aIsToB,bIsToA,weight))`
      : null,
    openmrsFetch,
    { revalidateOnFocus: false },
  );
  const results = data?.data?.results;
  const relatives = useMemo(
    () => results?.map((relationship) => getRelative(patientUuid, relationship)),
    [patientUuid, results],
  );

  return { error, isLoading: isValidating, refresh: mutate, relatives };
}

function getRelative(patientUuid: string, relationship: Relationship): Relative {
  const { endDate, personA, personB, relationshipType, uuid } = relationship;
  const isPatientA = patientUuid === personA.uuid;
  const relative = isPatientA ? personB : personA;

  return {
    uuid,
    age: relative.age,
    birthdate: relative.birthdate ?? null,
    birthdateEstimated: relative.birthdateEstimated ?? false,
    causeOfDeath: relative.causeOfDeath?.display ?? null,
    consanguinityDegree: relationshipType.weight ?? 0,
    dead: relative.dead,
    direction: isPatientA ? 'bIsToA' : 'aIsToB',
    endDate: endDate ?? null,
    isPatient: Boolean(relative.isPatient),
    name: relative.display,
    // Only a real Patient uuid may be used against patient endpoints.
    patientUuid: relative.isPatient ? relative.uuid : null,
    relationshipType: isPatientA ? relationshipType.bIsToA : relationshipType.aIsToB,
    relationshipTypeUUID: relationshipType.uuid,
    relativeUuid: relative.uuid,
  };
}
