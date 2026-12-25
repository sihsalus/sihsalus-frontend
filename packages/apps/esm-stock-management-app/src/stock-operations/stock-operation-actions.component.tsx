import { Button, type ButtonBaseProps } from '@carbon/react';
import { Arrival, CheckmarkOutline, CloseOutline, Departure, Error as ErrorIcon, Undo } from '@carbon/react/icons';
import { RequirePrivilege } from '@sihsalus/esm-rbac';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { stockManagementOperationsEditPrivilege } from '../constants';
import { type StockOperationDTO } from '../core/api/types/stockOperation/StockOperationDTO';
import {
  operationFromString,
  type StockOperationType,
  StockOperationTypeHasPrint,
} from '../core/api/types/stockOperation/StockOperationType';
import { getOperationActionName, launchStockOperationsModal, type OperationAction } from './stock-operation.utils';
import styles from './stock-operation-details.scss';
import useOperationTypePermisions from './stock-operations-forms/hooks/useOperationTypePermisions';
import StockOperationIssueStockButton from './stock-operations-modal/stock-operations-issue-stock-button.component';
import StockOperationPrintButton from './stock-operations-modal/stock-operations-print-button.component';

type Props = {
  stockOperation: StockOperationDTO;
  stockOperationType: StockOperationType;
};

const StockoperationActions: React.FC<Props> = ({ stockOperation, stockOperationType }) => {
  const { t } = useTranslation();
  const { requiresDispatchAcknowledgement } = useOperationTypePermisions(stockOperationType);
  const { canApprove, canEdit, canReceiveItems, isRequisitionAndCanIssueStock } = stockOperation.permission ?? {};
  const mayApprove = !canEdit && canApprove;
  const mayReceive = !canEdit && canReceiveItems;

  const renderButton = (
    action: OperationAction,
    renderIcon: ButtonBaseProps['renderIcon'],
    kind: ButtonBaseProps['kind'],
    label = getOperationActionName(t, action),
  ) => (
    <Button kind={kind} onClick={() => launchStockOperationsModal(action, stockOperation)} renderIcon={renderIcon}>
      {label}
    </Button>
  );

  return (
    <div className={styles.actions}>
      <RequirePrivilege privilege={stockManagementOperationsEditPrivilege} hideUnauthorized>
        <>
          {canEdit || mayApprove ? renderButton('CANCEL', ErrorIcon, 'danger--ghost') : null}
          {mayApprove ? renderButton('REJECT', CloseOutline, 'danger--ghost') : null}
          {mayApprove || mayReceive ? renderButton('RETURN', Undo, 'tertiary') : null}
          {mayApprove
            ? requiresDispatchAcknowledgement
              ? renderButton('DISPATCH', Departure, 'primary')
              : renderButton('APPROVE', CheckmarkOutline, 'primary')
            : null}
          {mayReceive ? renderButton('COMPLETE', Arrival, 'primary', t('completeDispatch', 'Complete dispatch')) : null}
          {isRequisitionAndCanIssueStock ? <StockOperationIssueStockButton operation={stockOperation} /> : null}
        </>
      </RequirePrivilege>
      {isRequisitionAndCanIssueStock ||
      StockOperationTypeHasPrint(operationFromString(stockOperationType.operationType)) ? (
        <StockOperationPrintButton operation={stockOperation} />
      ) : null}
    </div>
  );
};

export default StockoperationActions;
