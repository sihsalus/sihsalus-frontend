import { type FetchResponse, openmrsFetch, restBaseUrl } from '@openmrs/esm-framework';
import { useMemo } from 'react';
import useSWR from 'swr';
import type { Cohort, DefinitionDataRow } from '../../types';

/** What is saved from the history changes this list too. */
export const cohortsUrl = `${restBaseUrl}/cohort?v=full`;

export function useCohorts() {
  const { data, isLoading, isValidating, mutate } = useSWR<{ data: { results: Array<Cohort> } }, Error>(
    cohortsUrl,
    openmrsFetch,
  );

  const mappedCohorts: Array<DefinitionDataRow> = useMemo(() => {
    return data?.data?.results?.map((cohort) => ({
      id: cohort.uuid,
      name: cohort.name,
      description: cohort.description,
    }));
  }, [data]);

  return {
    cohorts: mappedCohorts ?? [],
    isLoading,
    isValidating,
    mutate,
  };
}

export const onDeleteCohort = async (cohort: string) => {
  const result: FetchResponse = await openmrsFetch(`${restBaseUrl}/cohort/${cohort}`, {
    method: 'DELETE',
  });
  return result;
};
