import { type FetchResponse, openmrsFetch, restBaseUrl } from '@openmrs/esm-framework';
import dayjs from 'dayjs';
import useSWR, { mutate } from 'swr';

import type { ConfigObject } from '../config-schema';

interface PatientSearchApiResult {
  uuid: string;
  identifiers?: PersonSearchResult['identifiers'];
  person?: {
    uuid?: string;
    display?: string;
    gender?: string;
    age?: number;
    birthdate?: string;
  };
}

interface PersonSearchApiResult {
  uuid: string;
  display?: string;
  gender?: string;
  age?: number;
  birthdate?: string;
}

export interface PersonSearchResult {
  uuid: string;
  display: string;
  gender?: string;
  age?: number;
  birthdate?: string;
  isPatient: boolean;
  identifiers: Array<{
    identifier: string;
    preferred?: boolean;
    identifierType: {
      display: string;
    };
  }>;
}

/** What the server needs to know about a relative who is not registered yet. */
export interface NewPerson {
  address?: string;
  birthdate: Date;
  birthdateEstimated?: boolean;
  familyName: string;
  familyName2?: string;
  gender: 'F' | 'M';
  givenName: string;
  maritalStatus?: string;
  middleName?: string;
  phoneNumber?: string;
}

/** Which side of the relationship the relative is on: `aIsToB` when the relative is person A. */
export type RelationshipDirection = 'aIsToB' | 'bIsToA';

export interface NewRelationship {
  endDate?: Date | null;
  mode: 'create' | 'search';
  /** The patient. */
  personA: string;
  /** The relative, once they are registered. */
  personB?: string;
  personBInfo?: NewPerson;
  relationshipDirection?: RelationshipDirection;
  relationshipType: string;
  startDate?: Date | null;
}

export interface PersonAttribute {
  attributeType: string;
  value: string;
}

type RelationshipSaveOperation = 'create-person' | 'select-person' | 'create-relationship';

export class RelationshipSaveError extends Error {
  readonly operation: RelationshipSaveOperation;
  readonly personUuid?: string;
  readonly originalError: unknown;

  constructor(operation: RelationshipSaveOperation, originalError: unknown, personUuid?: string) {
    super(`Unable to complete relationship operation: ${operation}`);
    this.name = 'RelationshipSaveError';
    this.operation = operation;
    this.originalError = originalError;
    this.personUuid = personUuid;
  }
}

export function getRelationshipRetryPersonUuid(error: unknown) {
  return error instanceof RelationshipSaveError && error.operation === 'create-relationship'
    ? error.personUuid
    : undefined;
}

const headers = { 'Content-Type': 'application/json' };

const refreshRelationships = () =>
  mutate((key) => typeof key === 'string' && key.startsWith(`${restBaseUrl}/relationship`));

export interface RelationshipUpdate {
  endDate: Date | null;
  relationshipType: string;
  startDate: Date | null;
}

export async function updateRelationship(relationshipUuid: string, update: RelationshipUpdate) {
  await openmrsFetch(`${restBaseUrl}/relationship/${relationshipUuid}`, {
    body: JSON.stringify(update),
    headers,
    method: 'POST',
  });
  refreshRelationships();
}

export async function deleteRelationship(relationshipUuid: string) {
  await openmrsFetch(`${restBaseUrl}/relationship/${relationshipUuid}`, { headers, method: 'DELETE' });
  refreshRelationships();
}

export async function fetchPerson(query: string): Promise<Array<PersonSearchResult>> {
  const encodedQuery = encodeURIComponent(query);
  const patientRepresentation =
    'custom:(uuid,identifiers:(identifier,preferred,identifierType:(display)),person:(uuid,display,gender,age,birthdate))';
  const personRepresentation = 'custom:(uuid,display,gender,age,birthdate)';
  const [patientsResponse, personsResponse] = await Promise.all([
    openmrsFetch<{ results: Array<PatientSearchApiResult> }>(
      `${restBaseUrl}/patient?q=${encodedQuery}&v=${patientRepresentation}`,
    ),
    openmrsFetch<{ results: Array<PersonSearchApiResult> }>(
      `${restBaseUrl}/person?q=${encodedQuery}&v=${personRepresentation}`,
    ),
  ]);

  const results: Array<PersonSearchResult> = (patientsResponse.data?.results ?? []).map((patient) => ({
    uuid: patient.person?.uuid ?? patient.uuid,
    display: patient.person?.display ?? '',
    gender: patient.person?.gender,
    age: patient.person?.age,
    birthdate: patient.person?.birthdate,
    isPatient: true,
    identifiers: patient.identifiers ?? [],
  }));
  const knownPersonUuids = new Set(results.map((person) => person.uuid));

  for (const person of personsResponse.data?.results ?? []) {
    if (!knownPersonUuids.has(person.uuid)) {
      results.push({
        ...person,
        display: person.display ?? '',
        isPatient: false,
        identifiers: [],
      });
    }
  }

  return results;
}

/** The server looks for two letters or more. */
const shortestSearch = 2;

export const usePeople = (search: string) =>
  useSWR<Array<PersonSearchResult>, Error>(
    search.length >= shortestSearch ? ['ficha-familiar/people', search] : null,
    ([, query]: [string, string]) => fetchPerson(query),
    { keepPreviousData: true },
  );

const createPerson = async (person: NewPerson, config: ConfigObject, extraAttributes: Array<PersonAttribute>) => {
  const { address, birthdate, birthdateEstimated, gender, maritalStatus, phoneNumber } = person;
  const response: FetchResponse<{ uuid: string }> = await openmrsFetch(`${restBaseUrl}/person`, {
    body: JSON.stringify({
      names: [
        {
          givenName: person.givenName.trim(),
          middleName: person.middleName?.trim() || undefined,
          familyName: person.familyName.trim(),
          familyName2: person.familyName2?.trim() || undefined,
          preferred: true,
        },
      ],
      gender,
      // A day, and not a moment: in the evening the server is already in the next one.
      birthdate: dayjs(birthdate).format('YYYY-MM-DD'),
      birthdateEstimated: birthdateEstimated ?? false,
      addresses: address?.trim() ? [{ preferred: true, address1: address.trim() }] : undefined,
      dead: false,
      attributes: [
        ...(phoneNumber?.trim()
          ? [{ attributeType: config.contactPersonAttributesUuid.telephone, value: phoneNumber.trim() }]
          : []),
        ...(maritalStatus
          ? [{ attributeType: config.maritalStatusPersonAttributeTypeUuid, value: maritalStatus }]
          : []),
        ...extraAttributes,
      ],
    }),
    headers,
    method: 'POST',
  });

  if (!response.data?.uuid) {
    throw new Error('The backend did not return the new person UUID');
  }
  return response.data.uuid;
};

export interface SavedRelationship {
  /** Whether the server also kept everything else that was written about somebody who was already registered. */
  areAttributesSaved: boolean;
  personCreated: boolean;
  personUuid: string;
}

export async function saveRelationship(
  relationship: NewRelationship,
  config: ConfigObject,
  extraAttributes: Array<PersonAttribute> = [],
): Promise<SavedRelationship> {
  const { endDate, mode, personA: patientUuid, personBInfo, relationshipDirection, relationshipType } = relationship;
  const startDate = relationship.startDate ?? undefined;
  let personUuid = relationship.personB;
  let personCreated = false;
  let areAttributesSaved = true;

  // A relative is a Person until an explicit patient-registration workflow promotes them.
  // Reuse personB after a partial failure so retrying cannot create a duplicate Person.
  if (mode === 'create' && !personUuid) {
    try {
      personUuid = await createPerson(personBInfo, config, extraAttributes);
      personCreated = true;
    } catch (error) {
      throw new RelationshipSaveError('create-person', error);
    }
  }

  if (!personUuid) {
    throw new RelationshipSaveError('select-person', new Error('A related person is required'));
  }

  // Add attributes to a Person selected through search mode.
  if (mode === 'search' && extraAttributes.length > 0) {
    const answers = await Promise.allSettled(
      extraAttributes.map((attribute) =>
        openmrsFetch(`${restBaseUrl}/person/${personUuid}/attribute`, {
          method: 'POST',
          headers,
          body: JSON.stringify(attribute),
        }),
      ),
    );
    areAttributesSaved = answers.every(({ status }) => status === 'fulfilled');
  }

  try {
    await openmrsFetch(`${restBaseUrl}/relationship`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        endDate: endDate ?? undefined,
        personA: relationshipDirection === 'aIsToB' ? personUuid : patientUuid,
        personB: relationshipDirection === 'aIsToB' ? patientUuid : personUuid,
        relationshipType,
        startDate,
      }),
    });
  } catch (error) {
    throw new RelationshipSaveError('create-relationship', error, mode === 'create' ? personUuid : undefined);
  }

  refreshRelationships();
  return { areAttributesSaved, personCreated, personUuid };
}
