import { Button, Form, InlineLoading, ModalBody, ModalFooter, ModalHeader, TextArea } from '@carbon/react';
import { getCoreTranslation, restBaseUrl, showSnackbar } from '@openmrs/esm-framework';
import React, { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type StopOperationActionType } from '../../core/api/types/stockOperation/StockOperationAction';
import { type StockOperationDTO } from '../../core/api/types/stockOperation/StockOperationDTO';
import { type StockOperationStatus } from '../../core/api/types/stockOperation/StockOperationStatus';
import { StockNotice } from '../../core/components/stock-notice/stock-notice.component';
import { translateStockOperationStatus, translateStockOperationType } from '../../core/utils/translationUtils';
import { useOptionNames } from '../../stock-lookups/stock-lookups.resource';
import { handleMutate } from '../../utils';
import { getOperationActionName, getOperationPlaces, type OperationAction } from '../stock-operation.utils';
import { describeRefusal } from '../stock-operation-refusal';
import { executeStockOperationAction } from '../stock-operations.resource';
import styles from './stock-operations.modal.scss';

/** The status in which every action leaves the operation. */
const nextStatuses: Record<OperationAction, StockOperationStatus> = {
  APPROVE: 'COMPLETED',
  CANCEL: 'CANCELLED',
  COMPLETE: 'COMPLETED',
  DISPATCH: 'DISPATCHED',
  REJECT: 'REJECTED',
  RETURN: 'RETURNED',
  SUBMIT: 'SUBMITTED',
};

const actionsWithReason: Array<StopOperationActionType> = ['CANCEL', 'REJECT', 'RETURN'];

interface StockOperationsModalProps {
  action: OperationAction;
  closeModal: () => void;
  operation: StockOperationDTO;
}

const StockOperationsModal: React.FC<StockOperationsModalProps> = ({ action, closeModal, operation }) => {
  const { t } = useTranslation();
  const getOptionName = useOptionNames();
  const reasonRef = useRef<HTMLTextAreaElement>(null);
  const [reason, setReason] = useState('');
  const [isReasonMissing, setIsReasonMissing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [refusal, setRefusal] = useState('');
  const actionName = getOperationActionName(t, action);
  const requiresReason = actionsWithReason.includes(action);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (requiresReason && !reason.trim()) {
      setIsReasonMissing(true);
      reasonRef.current?.focus();
      return;
    }

    setIsSaving(true);
    setRefusal('');
    try {
      await executeStockOperationAction({ name: action, reason: reason.trim(), uuid: operation.uuid });
      showSnackbar({
        kind: 'success',
        subtitle: [operation.operationNumber, translateStockOperationStatus(t, nextStatuses[action])]
          .filter(Boolean)
          .join(': '),
        title: t('operationUpdated', 'Operation updated'),
      });
      handleMutate(`${restBaseUrl}/stockmanagement/stockoperation`);
      closeModal();
    } catch (error) {
      setRefusal(describeRefusal(t, error, getOptionName));
      setIsSaving(false);
    }
  };

  return (
    <Form onSubmit={handleSubmit}>
      <ModalHeader
        closeModal={closeModal}
        title={t('actionOnOperation', '{{action}} operation {{number}}', {
          action: actionName,
          number: operation.operationNumber ?? '',
        })}
      />
      <ModalBody>
        {refusal ? (
          <StockNotice
            kind="error"
            subtitle={refusal}
            title={t('operationNotUpdated', 'The operation could not be updated')}
          />
        ) : null}
        <p>
          {[translateStockOperationType(t, operation.operationTypeName), getOperationPlaces(t, operation)]
            .filter(Boolean)
            .join(': ')}
        </p>
        {requiresReason ? (
          <TextArea
            className={styles.reason}
            enableCounter
            id="stock-operation-reason"
            invalid={isReasonMissing}
            invalidText={t('required', 'Required')}
            labelText={t('reason', 'Reason')}
            maxCount={500}
            onChange={(event) => {
              setReason(event.target.value);
              setIsReasonMissing(false);
            }}
            ref={reasonRef}
            value={reason}
          />
        ) : null}
      </ModalBody>
      <ModalFooter>
        <Button kind="secondary" onClick={closeModal}>
          {getCoreTranslation('close')}
        </Button>
        <Button
          disabled={isSaving}
          kind={action === 'CANCEL' || action === 'REJECT' ? 'danger' : 'primary'}
          type="submit"
        >
          {isSaving ? <InlineLoading description={actionName} /> : actionName}
        </Button>
      </ModalFooter>
    </Form>
  );
};

export default StockOperationsModal;
