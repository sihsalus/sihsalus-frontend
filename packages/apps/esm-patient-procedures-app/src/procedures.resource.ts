import { openmrsFetch, restBaseUrl, useDebounce } from '@openmrs/esm-framework';
import { useState } from 'react';
import useSWR, { useSWRConfig } from 'swr';
import type { ConceptSourceType } from './config-schema';
import type {
  ConceptReference,
  Procedure,
  ProcedureApiResponse,
  ProcedureTypeApiResponse,
  RawProcedure,
} from './types';

export type ConceptSource = { uuid: string; sourceType: ConceptSourceType };

const sourceTypeToRestParam: Record<Exclude<ConceptSourceType, 'any'>, string> = {
  'Concept class': 'class',
  'Concept set': 'memberOf',
  'Answer to': 'answerTo',
};

export const buildConceptSourceUrl = (source: ConceptSource): string | null => {
  if (!source.uuid || source.sourceType === 'any') {
    return null;
  }

  const resource = source.sourceType === 'Concept class' ? 'conceptclass' : 'concept';
  return `${restBaseUrl}/${resource}/${source.uuid}?v=custom:(uuid)`;
};

export const buildConceptSearchUrl = (query: string, source: ConceptSource): string => {
  const params = new URLSearchParams({ v: 'custom:(uuid,display)' });
  if (query) {
    if (source.sourceType === 'Concept set') {
      // REST memberOf searches filter text through q, not name/searchType.
      params.set('q', query);
    } else {
      params.set('name', query);
      params.set('searchType', 'fuzzy');
    }
  }
  if (source.uuid && source.sourceType !== 'any') {
    params.set(sourceTypeToRestParam[source.sourceType], source.uuid);
  }
  return `${restBaseUrl}/concept?${params.toString()}`;
};

export const useProcedureTypes = () => {
  const url = `${restBaseUrl}/proceduretype?v=full`;
  const { data, error, isLoading } = useSWR<{ data: ProcedureTypeApiResponse }, Error>(url, openmrsFetch);
  return { procedureTypes: data?.data?.results ?? [], isLoading, error };
};

export const useConceptSearch = (query: string, source: ConceptSource) => {
  const hasSourceFilter = Boolean(source.uuid) && source.sourceType !== 'any';
  const sourceUrl = buildConceptSourceUrl(source);
  const {
    data: sourceData,
    error: sourceError,
    isLoading: isLoadingSource,
  } = useSWR<{ data: { uuid: string } }, Error>(sourceUrl, openmrsFetch);
  const isSourceReady = !sourceUrl || Boolean(sourceData?.data?.uuid);
  const searchUrl = isSourceReady && (query || hasSourceFilter) ? buildConceptSearchUrl(query, source) : null;
  const { data, error, isLoading } = useSWR<{ data: { results: ConceptReference[] } }, Error>(searchUrl, openmrsFetch);

  const results = data?.data?.results ?? [];

  // TODO: RESTWS-1035: Currently the API returns duplicated results, remove the following once the bug is fixed
  const uniqueSearchResults = Array.from(new Map(results.map((concept) => [concept.uuid, concept])).values());

  return {
    searchResults: uniqueSearchResults,
    isSearching: isLoadingSource || isLoading,
    error: sourceError ?? error,
  };
};

export const saveProcedure = async (payload: RawProcedure) => {
  return openmrsFetch(`${restBaseUrl}/procedure`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: payload,
  });
};

export const updateProcedure = async (procedureUuid: string, payload: Omit<RawProcedure, 'patient'>) => {
  return openmrsFetch(`${restBaseUrl}/procedure/${procedureUuid}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: payload,
  });
};

export const useMutatePatientProcedures = (patientUuid: string) => {
  const { mutate } = useSWRConfig();
  return () =>
    mutate((key) => typeof key === 'string' && key.startsWith(`${restBaseUrl}/procedure?patient=${patientUuid}`));
};

const historyPageSize = 100;

/** Reads every page: a partial list would pass for the whole history and could not be sorted by date. */
const fetchAllProcedures = async (url: string): Promise<Array<Procedure>> => {
  const procedures = new Map<string, Procedure>();
  let startIndex = 0;
  let hasMore = true;
  while (hasMore) {
    const { data } = await openmrsFetch<ProcedureApiResponse>(`${url}&startIndex=${startIndex}`);
    if (!Array.isArray(data?.results)) {
      throw new Error('Invalid procedure search response.');
    }
    for (const procedure of data.results) {
      procedures.set(procedure.uuid, procedure);
    }
    startIndex += data.results.length;
    hasMore =
      typeof data.totalCount === 'number'
        ? procedures.size < data.totalCount
        : Boolean(data.links?.some((link) => link.rel === 'next'));
    if (hasMore && !data.results.length) {
      throw new Error('The procedure history is incomplete.');
    }
  }
  return [...procedures.values()];
};

export const useProcedures = (patientUuid: string) => {
  const url = `${restBaseUrl}/procedure?patient=${patientUuid}&v=full&limit=${historyPageSize}&totalCount=true`;
  const { data, error, isLoading, isValidating } = useSWR<Array<Procedure>, Error>(
    patientUuid ? url : null,
    fetchAllProcedures,
  );
  return { procedures: data ?? null, error, isLoading, isValidating };
};

export const deleteProcedure = async (procedureId: string, reason: string) => {
  const params = new URLSearchParams({ reason });
  return await openmrsFetch(`${restBaseUrl}/procedure/${procedureId}?${params}`, {
    method: 'DELETE',
  });
};

export const useConceptSearchField = (source: ConceptSource) => {
  const [searchTerm, setSearchTerm] = useState('');
  const debouncedSearchTerm = useDebounce(searchTerm);
  const { searchResults, isSearching, error } = useConceptSearch(debouncedSearchTerm, source);
  const clear = () => setSearchTerm('');
  return { searchTerm, setSearchTerm, searchResults, isSearching, error, clear };
};
