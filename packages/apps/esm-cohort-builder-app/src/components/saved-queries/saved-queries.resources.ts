import { type FetchResponse, openmrsFetch, restBaseUrl } from '@openmrs/esm-framework';
import { useMemo } from 'react';
import useSWR from 'swr';
import type { DefinitionDataRow, Response } from '../../types';

/** What is saved from the history changes this list too. */
export const queriesUrl = `${restBaseUrl}/reportingrest/dataSetDefinition?v=full`;

export function useQueries() {
  const { data, mutate } = useSWR<{ data: { results: Array<Response> } }, Error>(queriesUrl, openmrsFetch);

  const queries: Array<DefinitionDataRow> = useMemo(
    () =>
      (data?.data?.results ?? []).map(({ description, name, uuid }) => ({
        id: uuid,
        name: name.replace('[AdHocDataExport]', ''),
        description,
      })),
    [data],
  );

  return { queries, mutate };
}

export const deleteDataSet = async (queryID: string) => {
  const dataset: FetchResponse = await openmrsFetch(`${restBaseUrl}/reportingrest/adhocdataset/${queryID}?purge=true`, {
    method: 'DELETE',
  });
  return dataset;
};
