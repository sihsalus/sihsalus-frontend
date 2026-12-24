import {
  type FetchResponse,
  fhirBaseUrl,
  getLocale,
  openmrsFetch,
  restBaseUrl,
  useConfig,
  useFhirFetchAll,
} from '@openmrs/esm-framework';
import { uniqBy } from 'lodash-es';
import { useMemo } from 'react';
import useSWR from 'swr';
import useSWRImmutable from 'swr/immutable';
import { type ConfigObject } from '../config-schema';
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

const catalogOption = '(uuid,display,names:(name,locale,conceptNameType))';

/** The short name in the language of the person: "Caja" and not "Unidad de empaque de inventario: Caja". */
function getOptionName({ display, names }: Concept) {
  const [language] = getLocale().split(/[-_]/);
  const shortName = names?.find(
    ({ conceptNameType, locale }) => conceptNameType === 'SHORT' && locale?.startsWith(language),
  );
  return shortName?.name ?? display;
}

/**
 * A catalog of the module, with its options in `answers`. Content may define them as the answers of the concept or as
 * the members of a set, which is what SIH.SALUS does.
 */
export function useConcept(conceptUuid: string) {
  const apiUrl = `${restBaseUrl}/concept/${conceptUuid}?v=custom:(uuid,display,answers:${catalogOption},setMembers:${catalogOption})`;
  const { data, error, isLoading } = useSWRImmutable<
    {
      data: Concept;
    },
    Error
  >(conceptUuid ? apiUrl : null, openmrsFetch, {
    errorRetryCount: 2,
  });

  const concept = data?.data;
  const items = useMemo(() => {
    if (!concept) {
      return <Concept>{};
    }
    const options = concept.answers?.length ? concept.answers : (concept.setMembers ?? []);
    return { ...concept, answers: options.map((option) => ({ ...option, display: getOptionName(option) })) };
  }, [concept]);

  return {
    items,
    isLoading,
    error,
  };
}

/**
 * The inventory module writes units and reasons with the whole name of their concept, in whichever language it finds
 * first. This gives the name that the same option has in the forms.
 */
export function useOptionNames() {
  const { dispensingUnitsUUID, packingUnitsUUID, stockAdjustmentReasonUUID, stockTakeReasonUUID } =
    useConfig<ConfigObject>();
  const { items: adjustmentReasons } = useConcept(stockAdjustmentReasonUUID);
  const { items: dispensingUnits } = useConcept(dispensingUnitsUUID);
  const { items: packagingUnits } = useConcept(packingUnitsUUID);
  const { items: stockTakeReasons } = useConcept(stockTakeReasonUUID);

  return useMemo(() => {
    const optionNames = new Map(
      [adjustmentReasons, dispensingUnits, packagingUnits, stockTakeReasons]
        .flatMap(({ answers = [] }) => answers)
        .flatMap(({ display, names = [] }) => names.map(({ name }): [string, string] => [name, display])),
    );
    return (name?: string | null) => optionNames.get(name ?? '') ?? name ?? '';
  }, [adjustmentReasons, dispensingUnits, packagingUnits, stockTakeReasons]);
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
