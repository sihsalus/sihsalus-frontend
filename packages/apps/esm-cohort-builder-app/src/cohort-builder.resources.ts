import { type FetchResponse, fhirBaseUrl, openmrsFetch, restBaseUrl } from '@openmrs/esm-framework';
import dayjs from 'dayjs';
import type { Patient, SearchParams } from './types';
import { useOptions } from './use-options';

/**
 * @param searchParams query details
 */

interface SearchResults {
  rows: Patient[];
}

export const search = async (searchParams: SearchParams) => {
  const searchResults: FetchResponse<SearchResults> = await openmrsFetch(
    `${restBaseUrl}/reportingrest/adhocquery?v=full`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: searchParams.query,
    },
  );
  return searchResults;
};

export const useLocations = () => useOptions('location');

export const getDataSet = async (queryID: string) => {
  const results: FetchResponse<SearchResults> = await openmrsFetch(`${restBaseUrl}/reportingrest/dataSet/${queryID}`, {
    method: 'GET',
  });

  const dataset = results.data.rows.map((patient: Patient) => {
    patient.id = patient.patientId.toString();
    patient.name = `${patient.firstname} ${patient.lastname}`;

    return patient;
  });

  return dataset;
};

const membersPerPage = 100;
// Their identifiers travel in the address, which has a limit.
const patientsPerRequest = 50;

/** The people of a saved cohort. It only keeps who they are; their names, ages and sexes come from their records. */
export const getCohortMembers = async (cohortId: string): Promise<Array<Patient>> => {
  const members: Array<{ patientId: number; patientUuid: string }> = [];
  for (let isLast = false; !isLast; ) {
    const { data } = await openmrsFetch<{ results: typeof members }>(
      `${restBaseUrl}/cohort/${cohortId}/membership?v=custom:(patientId,patientUuid)&limit=${membersPerPage}&startIndex=${members.length}`,
    );
    members.push(...data.results);
    isLast = data.results.length < membersPerPage;
  }

  const patients = new Map<string, fhir.Patient>();
  for (let start = 0; start < members.length; start += patientsPerRequest) {
    const uuids = members.slice(start, start + patientsPerRequest).map(({ patientUuid }) => patientUuid);
    const { data } = await openmrsFetch<fhir.Bundle>(
      `${fhirBaseUrl}/Patient?_id=${uuids.join(',')}&_count=${patientsPerRequest}`,
    );
    for (const { resource } of data.entry ?? []) {
      patients.set(resource.id, resource as fhir.Patient);
    }
  }

  return members.map(({ patientId, patientUuid }) => {
    const { birthDate, gender, name } = patients.get(patientUuid) ?? {};
    return {
      id: String(patientId),
      patientId,
      name: [...(name?.[0]?.given ?? []), name?.[0]?.family].filter(Boolean).join(' '),
      age: birthDate ? dayjs().diff(birthDate, 'year') : undefined,
      gender: { female: 'F', male: 'M' }[gender as string] ?? '',
    };
  });
};
