import { getUserFacingErrorMessage, showSnackbar } from '@openmrs/esm-framework';
import { RequirePrivilege } from '@sihsalus/esm-rbac';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { stockManagementOperationsEditPrivilege } from '../constants';
import { RowButton } from '../core/components/list-page/list-page.component';
import { useStockOperationTypes } from '../stock-lookups/stock-lookups.resource';
import { launchStockoperationAddOrEditWorkSpace } from './stock-operation.utils';
import { getStockOperation } from './stock-operations.resource';

interface StockOperationNumberProps {
  isReadOnly?: boolean;
  number?: string | null;
  uuid: string;
}

/** The number of an operation, which opens its form for whoever may register operations. */
const StockOperationNumber: React.FC<StockOperationNumberProps> = ({ isReadOnly, number, uuid }) => {
  const { t } = useTranslation();
  const { types } = useStockOperationTypes();

  const openOperation = async () => {
    try {
      // Somebody else may have changed it since the list was loaded.
      const { data: operation } = await getStockOperation(uuid);
      const operationType = types.results.find((type) => type.uuid === operation.operationTypeUuid);
      launchStockoperationAddOrEditWorkSpace(
        t,
        operationType,
        operation,
        // Only an operation that is asked for on its own brings its requisition.
        operation.requisitionStockOperationUuid,
      );
    } catch (error) {
      showSnackbar({
        kind: 'error',
        subtitle: getUserFacingErrorMessage(error, t('tryAgain', 'Try again in a moment.')),
        title: t('errorLoadingStockOperation', 'Error loading stock operation'),
      });
    }
  };

  return isReadOnly || !types.results ? (
    number
  ) : (
    <RequirePrivilege fallback={number ?? ''} privilege={stockManagementOperationsEditPrivilege}>
      <RowButton onClick={openOperation}>{number}</RowButton>
    </RequirePrivilege>
  );
};

export default StockOperationNumber;
