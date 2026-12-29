import { type FetchResponse, openmrsFetch, restBaseUrl, toOmrsIsoString } from '@openmrs/esm-framework';
import type { NewCohort, Patient, Query } from '../../../types';

const patientsAtOnce = 10;

/** A search gives the number that the server keeps for each person, and a list needs their unique code. */
async function getPatientUuid({ id, identifier }: Patient): Promise<string> {
  const { data } = await openmrsFetch<{ results: Array<{ patientId: number; uuid: string }> }>(
    `${restBaseUrl}/patient?identifier=${encodeURIComponent(identifier ?? '')}&v=custom:(uuid,patientId)`,
  );
  // Two people may share a number of different documents.
  const patient = data.results.find(({ patientId }) => String(patientId) === id);
  if (!patient) {
    throw new Error('A member of the cohort was not found by its identifier.');
  }
  return patient.uuid;
}

/** Saves the people of a search as a patient list. Either all of them are saved, or none. */
export async function createCohort({ cohortType, description, location, name, patients }: NewCohort): Promise<void> {
  const members: Array<string> = [];
  for (let start = 0; start < patients.length; start += patientsAtOnce) {
    members.push(...(await Promise.all(patients.slice(start, start + patientsAtOnce).map(getPatientUuid))));
  }
  const startDate = toOmrsIsoString(new Date());

  await openmrsFetch(`${restBaseUrl}/cohortm/cohort`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: {
      name,
      description,
      cohortType,
      location,
      startDate,
      groupCohort: false,
      definitionHandlerClassname: 'org.openmrs.module.cohort.definition.handler.DefaultCohortDefinitionHandler',
      cohortMembers: members.map((patient) => ({ patient, startDate })),
    },
  });
}

/**
 * @returns Query
 * @param query
 */
export async function createQuery(query: Query): Promise<FetchResponse<Query>> {
  return await openmrsFetch(`${restBaseUrl}/reportingrest/adhocdataset`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: query,
  });
}
