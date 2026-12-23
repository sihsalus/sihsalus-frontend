import { useConfig } from '@openmrs/esm-framework';
import {
  collectOrderableConcepts,
  type SearchableConcept,
  searchOrderableConcepts,
  useOrderableConceptSets,
} from '@openmrs/esm-patient-common-lib';
import { useMemo } from 'react';
import type { ConfigObject } from '../../config-schema';

export interface TestType extends SearchableConcept {}

export function useTestTypes(
  searchTerm: string,
  orderableConceptSets: Array<string>,
): {
  testTypes: Array<TestType>;
  isLoading: boolean;
  error: Error;
} {
  // Pasamos un string vacío a useOrderableConceptSets para que retorne todos los miembros sin filtrar
  // prematuramente a nivel del set principal o intermedio.
  const { concepts, isLoading, error } = useOrderableConceptSets('', orderableConceptSets);
  const { testTypeSearchAliases = {} } = useConfig<ConfigObject>();
  const catalog = useMemo(
    () => collectOrderableConcepts(concepts ?? [], testTypeSearchAliases),
    [concepts, testTypeSearchAliases],
  );

  const results = useMemo(() => {
    if (isLoading || error || !concepts) {
      return { testTypes: [], isLoading, error };
    }

    return {
      testTypes: searchOrderableConcepts(catalog, searchTerm),
      isLoading,
      error,
    };
  }, [isLoading, concepts, error, searchTerm, catalog]);

  return results;
}
