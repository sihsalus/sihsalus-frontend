import { useMemo } from 'react';
import { TASK_STOCKMANAGEMENT_STOCKOPERATIONS_MUTATE } from '../../../constants';
import { useStockOperationTypes, useStockPrivileges } from '../../../stock-lookups/stock-lookups.resource';

/** The types of operation that the signed-in person may register in some place. */
const useFilteredOperationTypesByRoles = () => {
  const { types, isLoading: isLoadingTypes, error: typesError } = useStockOperationTypes();
  const { privileges, isLoading: isLoadingPrivileges, error: privilegesError } = useStockPrivileges();

  const operationTypes = useMemo(() => {
    const allowedUuids = new Set(
      privileges
        ?.filter(({ privilege }) => privilege === TASK_STOCKMANAGEMENT_STOCKOPERATIONS_MUTATE)
        .map(({ operationTypeUuid }) => operationTypeUuid),
    );
    return types.results?.filter(({ uuid }) => allowedUuids.has(uuid)) ?? [];
  }, [privileges, types]);

  return {
    operationTypes,
    isLoading: isLoadingTypes || isLoadingPrivileges,
    error: typesError || privilegesError,
  };
};

export default useFilteredOperationTypesByRoles;
