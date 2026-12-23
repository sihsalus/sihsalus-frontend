import {
  collectOrderableConcepts,
  type SearchableConcept,
  type SearchEquivalence,
  searchOrderableConcepts,
  useOrderableConceptSets,
} from '@openmrs/esm-patient-common-lib';
import { useMemo } from 'react';

/** Searches the catalog of an order type and lists the names that start closest to what was typed first. */
export function useOrderableConcepts(
  searchTerm: string,
  orderableConceptSets: Array<string>,
  searchEquivalences?: Array<SearchEquivalence>,
): { results: Array<SearchableConcept>; isLoading: boolean; error?: Error } {
  // The empty term loads the whole catalog: the shared hook only finds literal fragments of a name.
  const { concepts, isLoading, error } = useOrderableConceptSets('', orderableConceptSets);
  const catalog = useMemo(() => collectOrderableConcepts(concepts), [concepts]);
  const results = useMemo(
    () =>
      searchTerm.trim()
        ? [...searchOrderableConcepts(catalog, searchTerm, searchEquivalences)].sort(
            (a, b) => a.matchPosition - b.matchPosition || a.label.length - b.label.length,
          )
        : catalog,
    [catalog, searchEquivalences, searchTerm],
  );

  return { results, isLoading, error };
}
