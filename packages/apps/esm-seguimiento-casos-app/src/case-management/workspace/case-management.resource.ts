import { openmrsFetch, restBaseUrl } from '@openmrs/esm-framework';
import { useMemo } from 'react';
import useSWR from 'swr';
import useSWRImmutable from 'swr/immutable';

interface PersonReference {
  uuid: string;
  display: string;
}

interface Provider {
  uuid: string;
  display: string;
  person: PersonReference | null;
}

export interface RelationshipType {
  uuid: string;
  /** What the person who follows the case is to the patient, e.g. "Agente Comunitario". */
  displayAIsToB: string;
  displayBIsToA: string;
}

export interface PatientCase {
  uuid: string;
  personA: PersonReference;
  personB: PersonReference;
  relationshipType: RelationshipType;
  startDate: string | null;
  endDate: string | null;
}

const relationshipTypeRepresentation = '(uuid,displayAIsToB,displayBIsToA)';
const caseRepresentation = `custom:(uuid,personA:(uuid,display),personB:(uuid,display),relationshipType:${relationshipTypeRepresentation},startDate,endDate)`;

/** A case ties whoever follows it to a patient. The family ties of the same person are not cases. */
const isCaseType = (type: RelationshipType | null | undefined) => type?.displayBIsToA === 'Paciente';

/** The cases that this person follows, the most recent first. */
export function usePatientCases(personUuid: string | undefined) {
  const { data, error, mutate } = useSWR<{ data: { results: Array<PatientCase> } }, Error>(
    personUuid ? `${restBaseUrl}/relationship?person=${personUuid}&v=${caseRepresentation}` : null,
    openmrsFetch,
  );

  const cases = useMemo(
    () =>
      data?.data.results
        .filter(({ personA, relationshipType }) => personA.uuid === personUuid && isCaseType(relationshipType))
        .sort((a, b) => (b.startDate ?? '').localeCompare(a.startDate ?? '')),
    [data, personUuid],
  );

  return { cases, error, refresh: () => mutate() };
}

/** The ways of following a patient that the content defines. */
export function useCaseTypes() {
  const { data, error } = useSWRImmutable<{ data: { results: Array<RelationshipType> } }, Error>(
    `${restBaseUrl}/relationshiptype?v=custom:${relationshipTypeRepresentation}`,
    openmrsFetch,
  );

  return { caseTypes: data?.data.results.filter(isCaseType), error };
}

/** Whoever can follow a case, with the signed-in person first because it is the usual choice. */
export function useCaseManagers(signedInPerson: { uuid: string; display?: string } | undefined) {
  const { data } = useSWRImmutable<{ data: { results: Array<Provider> } }, Error>(
    `${restBaseUrl}/provider?v=custom:(uuid,display,person:(uuid,display))`,
    openmrsFetch,
  );

  return useMemo(() => {
    const managers = new Map<string, string>();
    if (signedInPerson) {
      managers.set(signedInPerson.uuid, splitPersonDisplay(signedInPerson.display ?? '').name);
    }
    for (const { display, person } of data?.data.results ?? []) {
      if (person && !managers.has(person.uuid)) {
        managers.set(person.uuid, splitPersonDisplay(display).name);
      }
    }
    return Array.from(managers, ([id, text]) => ({ id, text }));
  }, [data, signedInPerson]);
}

export interface NewCase {
  manager: string;
  patient: string;
  startDate: Date;
  type: string;
}

export function saveCase({ manager, patient, startDate, type }: NewCase) {
  return openmrsFetch(`${restBaseUrl}/relationship`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: { personA: manager, personB: patient, relationshipType: type, startDate: startDate.toISOString() },
  });
}

export function closeCase(relationshipUuid: string, endDate: Date) {
  return openmrsFetch(`${restBaseUrl}/relationship/${relationshipUuid}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: { endDate: endDate.toISOString() },
  });
}

/** The server shows a patient as "identifier - name" and anybody else only by name. */
export function splitPersonDisplay(display: string): { identifier?: string; name: string } {
  const separator = display.indexOf(' - ');
  return separator === -1
    ? { name: display }
    : { identifier: display.slice(0, separator), name: display.slice(separator + 3) };
}
