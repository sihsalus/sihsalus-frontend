import { type FetchResponse, openmrsFetch, restBaseUrl } from '@openmrs/esm-framework';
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

interface CohortMember {
  patient: {
    patientId: number;
    identifiers: Array<{ identifier: string; preferred: boolean }>;
    person: { age: number; display: string; gender: string };
  };
  voided: boolean;
}

/** The people of a saved cohort, which is a patient list. */
export const getCohortMembers = async (cohortId: string): Promise<Array<Patient>> => {
  const representation =
    'custom:(voided,patient:(patientId,identifiers:(identifier,preferred),person:(display,age,gender)))';
  const members: Array<CohortMember> = [];
  for (let isLast = false; !isLast; ) {
    const { data } = await openmrsFetch<{ results: Array<CohortMember> }>(
      `${restBaseUrl}/cohortm/cohortmember?cohort=${cohortId}&v=${representation}&limit=${membersPerPage}&startIndex=${members.length}`,
    );
    members.push(...data.results);
    isLast = data.results.length < membersPerPage;
  }

  return members
    .filter(({ voided }) => !voided)
    .map(({ patient: { identifiers, patientId, person } }) => ({
      id: String(patientId),
      identifier: (identifiers.find(({ preferred }) => preferred) ?? identifiers[0])?.identifier,
      patientId,
      name: person.display,
      age: person.age,
      gender: person.gender,
    }));
};
