import { type FetchResponse, openmrsFetch, restBaseUrl, useConfig } from '@openmrs/esm-framework';
import { useMemo } from 'react';
import useSWR from 'swr';
import type { ConfigObject } from '../../config-schema';
import type { Cohort, DefinitionDataRow } from '../../types';

/**
 * Saved cohorts are patient lists: the server refuses the cohorts of OpenMRS while its cohort module is active.
 * What is saved from the history changes this list too.
 */
export const getCohortsUrl = (cohortType: string) =>
  `${restBaseUrl}/cohortm/cohort?cohortType=${cohortType}&v=custom:(uuid,name,description)&limit=100`;

export function useCohorts() {
  const { savedCohortTypeUuid } = useConfig<ConfigObject>();
  const { data, isLoading, isValidating, mutate } = useSWR<{ data: { results: Array<Cohort> } }, Error>(
    getCohortsUrl(savedCohortTypeUuid),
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
  const result: FetchResponse = await openmrsFetch(`${restBaseUrl}/cohortm/cohort/${cohort}`, {
    method: 'DELETE',
  });
  return result;
};
