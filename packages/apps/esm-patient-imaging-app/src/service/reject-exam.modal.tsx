import { Button, ModalBody, ModalFooter, ModalHeader, TextArea } from '@carbon/react';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import styles from '../imaging/components/modal.scss';
import type { ImagingOrder } from './imaging-orders.resource';
import { getExamName, useMoveExam } from './use-move-exam';

interface RejectExamModalProps {
  closeModal: () => void;
  order: ImagingOrder;
}

/** The professional who asked for the exam reads the reason in the orders of the patient. */
const RejectExamModal: React.FC<RejectExamModalProps> = ({ closeModal, order }) => {
  const { t } = useTranslation();
  const { canWrite, isMoving, move } = useMoveExam();
  const [reason, setReason] = useState('');

  const reject = async () => {
    const isRejected = await move(order, 'DECLINED', {
      title: t('examRejected', 'Exam rejected'),
      comment: reason.trim(),
    });
    if (isRejected) closeModal();
  };

  return (
    <>
      <ModalHeader closeModal={closeModal} title={t('rejectExam', 'Reject exam')} />
      <ModalBody hasForm>
        <p className={styles.explanation}>{getExamName(order)}</p>
        <TextArea
          data-modal-primary-focus
          helperText={t('rejectionReasonHelp', 'The professional who asked for the exam will read it.')}
          id="reject-exam-reason"
          labelText={t('rejectionReason', 'Reason for rejection')}
          maxLength={1000}
          onChange={(event) => setReason(event.target.value)}
          rows={3}
          value={reason}
        />
      </ModalBody>
      <ModalFooter>
        <Button kind="secondary" onClick={closeModal}>
          {t('cancel', 'Cancel')}
        </Button>
        <Button disabled={!canWrite || isMoving || !reason.trim()} kind="danger" onClick={reject}>
          {t('rejectExam', 'Reject exam')}
        </Button>
      </ModalFooter>
    </>
  );
};

export default RejectExamModal;
