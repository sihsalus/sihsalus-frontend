import { type FetchResponse, fhirBaseUrl, openmrsFetch, restBaseUrl, useFhirFetchAll } from '@openmrs/esm-framework';
import { uniqBy } from 'lodash-es';
import { useMemo } from 'react';
import useSWR from 'swr';
import { type ResourceFilterCriteria, type ResourceRepresentation, toQueryParams } from '../core/api/api';
import { type Concept } from '../core/api/types/concept/Concept';
import { type Drug } from '../core/api/types/concept/Drug';
import { type Patient } from '../core/api/types/identity/Patient';
import { type PrivilegeScope } from '../core/api/types/identity/PriviledgeScope';
import { type Role } from '../core/api/types/identity/Role';
import { type User } from '../core/api/types/identity/User';
import { type OpenMRSLocation, type OpenMRSLocationTag } from '../core/api/types/Location';
import { type PageableResult } from '../core/api/types/PageableResult';
import { type Party } from '../core/api/types/Party';
import { type StockOperationType } from '../core/api/types/stockOperation/StockOperationType';

export type ConceptFilterCriteria = ResourceFilterCriteria;
export type DrugFilterCriteria = ResourceFilterCriteria;
export type LocationFilterCriteria = ResourceFilterCriteria;
export type PatientFilterCriteria = ResourceFilterCriteria;
export type UserFilterCriteria = ResourceFilterCriteria;

interface FHIRResponse {
  entry: Array<{ resource: fhir.Location }>;
  total: number;
  type: string;
  resourceType: string;
}

// getLocations
export function useStockLocations(filter: LocationFilterCriteria) {
  const apiUrl = `${restBaseUrl}/location${toQueryParams(filter, false)}`;
  const { data, error, isLoading } = useSWR<
    {
      data: PageableResult<OpenMRSLocation>;
    },
    Error
  >(apiUrl, openmrsFetch);
  return {
    locations: data?.data || <PageableResult<OpenMRSLocation>>{},
    errorLocation: error,
    isLoadingLocations: isLoading,
  };
}
/* Get locations tagged to perform stock related activities.
   Unless a location is tag as main store, main pharmacy or dispensing, it will not be fetched.
*/
export function useStockTagLocations() {
  const apiUrl = `${fhirBaseUrl}/Location?_summary=data&_tag=main store,main pharmacy,dispensary `;
  const { data, error, isLoading } = useFhirFetchAll<fhir.Location>(apiUrl);

  return {
    stockLocations: uniqBy(data, 'id') ?? [],
    isLoading,
    error,
  };
}

// getLocationWithIdByUuid
export function useLocationWithIdByUuid(id: string) {
  const apiUrl = `${restBaseUrl}/stockmanagement/location/${id}`;
  const { data, error, isLoading } = useSWR<
    {
      data: PageableResult<OpenMRSLocation>;
    },
    Error
  >(apiUrl, openmrsFetch);
  return {
    items: data.data ? data.data : [],
    isLoading,
    error,
  };
}

//  deleteLocation
export function deleteLocation(id: string) {
  const apiUrl = `${restBaseUrl}/stockmanagement/location/${id}`;
  const abortController = new AbortController();
  return openmrsFetch(apiUrl, {
    method: 'DELETE',
    headers: {
      'Content-Type': 'application/json',
    },
    signal: abortController.signal,
  });
}

// getLocationTags
export function useLocationTags(q: string) {
  const apiUrl = `${restBaseUrl}/locationtag?v=default${q && q.length > 0 ? '&q=' + encodeURIComponent(q) : ''}`;
  const { data, error, isLoading } = useSWR<
    {
      data: PageableResult<OpenMRSLocationTag>;
    },
    Error
  >(apiUrl, openmrsFetch);
  return {
    items: data.data ? data.data : [],
    isLoading,
    error,
  };
}

// getRoles
export function useRoles(filter: ResourceFilterCriteria) {
  const apiUrl = `${restBaseUrl}/role${toQueryParams(filter)}`;
  const { data, error, isLoading } = useSWR<
    {
      data: PageableResult<Role>;
    },
    Error
  >(apiUrl, openmrsFetch);
  return {
    items: data?.data || <PageableResult<Role>>{},
    isLoading,
    error,
  };
}

// getStockOperationTypes
export function useStockOperationTypes() {
  const apiUrl = `${restBaseUrl}/stockmanagement/stockoperationtype?v=default`;
  const { data, isLoading, error } = useSWR<
    {
      data: PageableResult<StockOperationType>;
    },
    Error
  >(apiUrl, openmrsFetch);
  return {
    types: data?.data || <PageableResult<StockOperationType>>{},
    isLoading,
    error,
  };
}

// getUsers
export function useUsers(filter: UserFilterCriteria) {
  const apiUrl = `${restBaseUrl}/user${toQueryParams(filter)}`;
  const { data, error, isLoading } = useSWR<
    {
      data: PageableResult<User>;
    },
    Error
  >(apiUrl, openmrsFetch);
  return {
    items: data?.data || <PageableResult<User>>{},
    isLoading,
    error,
  };
}

// getUser
export function useUser(id: string, v?: string) {
  const apiUrl = `${restBaseUrl}/user/${id}${toQueryParams({ v: (v as ResourceRepresentation) || undefined })}`;
  const { data, error, isLoading } = useSWR<
    {
      data: User;
    },
    Error
  >(id ? apiUrl : null, openmrsFetch);
  return {
    data: data?.data || <User>{},
    isLoading,
    error,
  };
}

/**
 * A catalog of the module, with its options in `answers`. Content may define them as the answers of the concept or as
 * the members of a set, which is what SIH.SALUS does.
 */
export function useConcept(conceptUuid: string) {
  const apiUrl = `${restBaseUrl}/concept/${conceptUuid}`;
  const { data, error, isLoading } = useSWR<
    {
      data: Concept;
    },
    Error
  >(conceptUuid ? apiUrl : null, openmrsFetch, {
    errorRetryCount: 2,
  });

  const concept = data?.data;
  const items = useMemo(
    () =>
      concept
        ? { ...concept, answers: concept.answers?.length ? concept.answers : (concept.setMembers ?? []) }
        : <Concept>{},
    [concept],
  );

  return {
    items,
    isLoading,
    error,
  };
}

// getParties
export function useParties() {
  const apiUrl = `${restBaseUrl}/stockmanagement/party?v=default`;
  const { data, error, isLoading } = useSWR<
    {
      data: PageableResult<Party>;
    },
    Error
  >(apiUrl, openmrsFetch);

  return {
    items: data?.data || <PageableResult<Party>>{},
    isLoading,
    error,
  };
}

export function getParties(): Promise<FetchResponse<PageableResult<Party>>> {
  const apiUrl = `${restBaseUrl}/stockmanagement/party?v=default`;
  return openmrsFetch(apiUrl);
}

// getDrugs
export function useDrugs(filter: DrugFilterCriteria, enabled = true) {
  const apiUrl = `${restBaseUrl}/drug${toQueryParams(filter)}`;
  const { data, error, isLoading } = useSWR<
    {
      data: PageableResult<Drug>;
    },
    Error
  >(enabled ? apiUrl : null, openmrsFetch);
  return {
    items: data?.data || <PageableResult<Drug>>{},
    isLoading,
    error,
  };
}

// getConcepts
export function useConcepts(filter: ConceptFilterCriteria) {
  const apiUrl = `${restBaseUrl}/concept${toQueryParams(filter)}`;
  const { data, error, isLoading } = useSWR<
    {
      data: PageableResult<Concept>;
    },
    Error
  >(apiUrl, openmrsFetch);
  return {
    items: data?.data || <PageableResult<Concept>>{},
    isLoading,
    error,
  };
}

// getPatients
export function usePatients(filter: ConceptFilterCriteria) {
  const apiUrl = `${restBaseUrl}/patient${toQueryParams(filter)}`;
  const { data, error, isLoading } = useSWR<
    {
      data: PageableResult<Patient>;
    },
    Error
  >(apiUrl, openmrsFetch);
  return {
    items: data.data ? data.data : [],
    isLoading,
    error,
  };
}

// get a Patient
export function usePatient(patientUuid: string) {
  const customePresentation = 'custom:(uuid,display,identifiers,links)';
  const url = `${restBaseUrl}/patient/${patientUuid}?v=${customePresentation}`;
  const { isLoading, error, data } = useSWR<FetchResponse<Patient>>(url, openmrsFetch);
  return { isLoading, error, patient: data?.data };
}

/**
 * What the signed-in person may do with the stock, for each place and type of operation. Anyone can ask it about
 * themselves, while the list of user role scopes is only for whoever manages them.
 */
export function useStockPrivileges() {
  const { data, error, isLoading } = useSWR<FetchResponse<{ privileges?: Array<PrivilegeScope> }>, Error>(
    `${restBaseUrl}/stockmanagement/session`,
    openmrsFetch,
  );

  return { error, isLoading, privileges: data?.data?.privileges };
}
