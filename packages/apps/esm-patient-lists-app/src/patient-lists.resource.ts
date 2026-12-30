import {
  formatDate,
  getPreferredIdentifier,
  openmrsFetch,
  parseDate,
  restBaseUrl,
  useOpenmrsFetchAll,
} from '@openmrs/esm-framework';

/**
 * Represents a cohort object returned by the OpenMRS Cohort resource https://github.com/openmrs/openmrs-module-cohort#readme.
 */
export interface Cohort {
  attributes: Array<unknown>;
  cohortType: {
    display: string;
    uuid: string;
  };
  description: string;
  display: string;
  endDate?: string | null;
  groupCohort: boolean | null;
  isStarred?: boolean;
  links: Array<Record<string, string>>;
  location: Location | null;
  name: string;
  resourceVersion: string;
  size: number;
  startDate: string | null;
  type: string;
  uuid: string;
  voided: boolean;
  voidReason: string | null;
}

export interface CohortMember {
  attributes: Array<unknown>;
  cohort: Cohort;
  display: string;
  endDate: string | null;
  patient: {
    uuid: string;
    identifiers: Array<{
      display: string;
      uuid: string;
      identifier: string;
      identifierType?: {
        display?: string;
        name?: string;
      };
    }>;
    person: {
      uuid: string;
      display: string;
      gender: string;
      age: string;
    };
  };
  startDate: string;
  uuid: string;
  voided: boolean;
}

export interface CohortType {
  display: string;
  uuid: string;
}

export interface MappedList {
  attributes: Array<unknown>;
  description: string;
  id: string;
  name: string;
  size: number;
  startDate: string;
  type: string;
}

export interface MappedListMembers {
  identifier: string;
  membershipUuid: string;
  name: string;
  sex: string;
  startDate: string;
  patientUuid: string;
}

export interface OpenmrsCohort {
  uuid: string;
  resourceVersion: string;
  name: string;
  description: string;
  attributes: Array<unknown>;
  links: Array<Record<string, unknown>>;
  location: Location | null;
  groupCohort: boolean | null;
  startDate: string | null;
  endDate: string | null;
  voidReason: string | null;
  voided: boolean;
  isStarred?: boolean;
  type?: string;
  size: number;
  cohortType?: CohortType;
}

/**
 * The server cuts every answer to a page, whose size is one of its settings. The lists are read until the last page, and
 * all the pages are read again each time, because another module adds and removes patients.
 */
const allPages = { fetcher: openmrsFetch, swrInfiniteConfig: { revalidateAll: true } };

/**
 * Fetches patient lists from the OpenMRS Cohort resource.
 * @returns An object containing the patient lists, loading state, and error state.
 */

export function usePatientLists() {
  const custom = 'custom:(uuid,name,description,display,size,attributes,cohortType,startDate,endDate)';
  const { data, error, mutate, isValidating, isLoading } = useOpenmrsFetchAll<OpenmrsCohort>(
    `${restBaseUrl}/cohortm/cohort?v=${encodeURIComponent(custom)}`,
    allPages,
  );

  // Map the properties to match the MappedList interface
  const mapProperties = (cohort: OpenmrsCohort) => ({
    attributes: cohort.attributes,
    description: cohort.description,
    id: cohort.uuid,
    name: cohort.name,
    size: cohort.size,
    startDate: cohort.startDate || '',
    type: cohort.cohortType?.display || '',
  });

  const patientLists = (data ?? []).map(mapProperties);

  return {
    patientLists,
    isLoading,
    error,
    mutate,
    isValidating,
  };
}

/**
 * Fetches all the members of a patient list from the OpenMRS Cohort resource.
 * @param listUuid - The UUID of the patient list to fetch members for.
 * @returns An object containing the members of the patient list, loading state, and error state.
 */
export function usePatientListMembers(listUuid: string) {
  const { data, error, isLoading } = useOpenmrsFetchAll<CohortMember>(
    listUuid ? `${restBaseUrl}/cohortm/cohortmember?${new URLSearchParams({ cohort: listUuid, v: 'full' })}` : null,
    allPages,
  );

  // Map the properties of the fetched members to a simpler object.
  const mapProperties = (listMember) => ({
    identifier: getPreferredIdentifier(listMember?.patient?.identifiers)?.identifier ?? null,
    membershipUuid: listMember?.uuid,
    name: listMember?.patient?.person?.display,
    sex: listMember?.patient?.person?.gender,
    startDate: formatDate(parseDate(listMember?.startDate)),
    patientUuid: `${listMember?.patient?.uuid}`,
  });

  const listMembers: Array<MappedListMembers> = (data ?? []).map(mapProperties);

  return {
    listMembers,
    isLoading,
    error,
  };
}
