import { showModal } from '@openmrs/esm-framework';
import { type TFunction } from 'i18next';
import { type StopOperationActionType } from '../core/api/types/stockOperation/StockOperationAction';
import { type StockOperationDTO } from '../core/api/types/stockOperation/StockOperationDTO';
import { type StockOperationStatus } from '../core/api/types/stockOperation/StockOperationStatus';
import { type StockOperationType } from '../core/api/types/stockOperation/StockOperationType';
import { openStockForm } from '../core/utils/open-form';
import { translateStockLocation, translateStockOperationType } from '../core/utils/translationUtils';

/** Where the stock comes from and where it goes. */
export const getOperationPlaces = (
  t: TFunction,
  { destinationName, sourceName }: Pick<StockOperationDTO, 'destinationName' | 'sourceName'>,
) =>
  [sourceName, destinationName]
    .filter(Boolean)
    .map((name) => translateStockLocation(t, name))
    .join(' → ');

/** Who answers for the operation. A name typed later goes first, because the server never forgets the user it had. */
export const getResponsibleName = ({
  responsiblePersonFamilyName,
  responsiblePersonGivenName,
  responsiblePersonOther,
}: Pick<StockOperationDTO, 'responsiblePersonFamilyName' | 'responsiblePersonGivenName' | 'responsiblePersonOther'>) =>
  responsiblePersonOther || [responsiblePersonFamilyName, responsiblePersonGivenName].filter(Boolean).join(' ');

export const getEditTitle = (t: TFunction, { operationTypeName }: Pick<StockOperationDTO, 'operationTypeName'>) =>
  t('editOperationTitle', 'Edit {{operationType}}', {
    operationType: translateStockOperationType(t, operationTypeName),
  });

export const launchStockoperationAddOrEditWorkSpace = (
  t: TFunction,
  operationType: StockOperationType,
  stockOperation?: StockOperationDTO,
  stockRequisitionUuid?: string, // Only supplied on stock issue (when workspace is launched for stock issue)
) => {
  openStockForm('stock-operation-form-workspace', {
    workspaceTitle: stockOperation
      ? getEditTitle(t, stockOperation)
      : t('newOperationTitle', 'New: {{operationName}}', {
          operationName: translateStockOperationType(t, operationType?.name),
        }),
    stockOperationType: operationType,
    stockOperation: stockOperation,
    stockRequisitionUuid: stockRequisitionUuid,
  });
};

/** What can be done with a whole operation. */
export type OperationAction = Exclude<StopOperationActionType, 'QUANTITY_RECEIVED'>;

export const getOperationActionName = (t: TFunction, action: OperationAction) =>
  ({
    APPROVE: t('approve', 'Approve'),
    CANCEL: t('cancel', 'Cancel'),
    COMPLETE: t('complete', 'Complete'),
    DISPATCH: t('dispatch', 'Dispatch'),
    REJECT: t('reject', 'Reject'),
    RETURN: t('return', 'Return'),
    SUBMIT: t('submit', 'Submit'),
  })[action];

/** The status in which every action leaves the operation. */
export const nextStatuses: Record<OperationAction, StockOperationStatus> = {
  APPROVE: 'COMPLETED',
  CANCEL: 'CANCELLED',
  COMPLETE: 'COMPLETED',
  DISPATCH: 'DISPATCHED',
  REJECT: 'REJECTED',
  RETURN: 'RETURNED',
  SUBMIT: 'SUBMITTED',
};

/** Asks for confirmation, and for the reason when it stops the operation, before doing it. */
export const launchStockOperationsModal = (action: OperationAction, operation: StockOperationDTO) => {
  const dispose = showModal('stock-operations-modal', { action, closeModal: () => dispose(), operation });
};
