import { Button, ModalBody, ModalFooter, ModalHeader } from '@carbon/react';
import { showSnackbar } from '@openmrs/esm-framework';
import React, { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { updateProcedureStepStatus } from '../../api';
import { useImagingOperation } from '../utils/use-imaging-operation';

interface UpdateProcedureStepStatusProps {
  closeChangeStepStatusModel: () => void;
  stepId: number;
  status: 'completed' | 'rejected';
  mutateSteps: () => void;
}

const UpdateProcedureStepStatusModal: React.FC<UpdateProcedureStepStatusProps> = ({
  closeChangeStepStatusModel,
  stepId,
  status,
  mutateSteps,
}) => {
  const { t } = useTranslation();
  const { start, isCurrent, finish, isPending, canWrite } = useImagingOperation(`${stepId}:${status}`);
  const isPerformed = status === 'completed';
  const action = isPerformed
    ? t('markExamPerformed', 'Mark as performed')
    : t('markExamNotPerformed', 'Mark as not performed');

  const handleChangeStepStatus = useCallback(async () => {
    const controller = start();
    if (!controller) return;
    try {
      await updateProcedureStepStatus(status, stepId, controller);
      if (!isCurrent(controller)) return;
      void Promise.resolve()
        .then(() => mutateSteps())
        .catch(() => {
          /* The read hook displays revalidation errors. */
        });
      closeChangeStepStatusModel();
      showSnackbar({
        isLowContrast: true,
        kind: 'success',
        title: t('changeStepStatus', 'Exam status saved'),
      });
    } catch {
      if (!isCurrent(controller)) return;
      showSnackbar({
        isLowContrast: false,
        kind: 'error',
        title: t('errorChangeStepStatus', 'The exam status could not be saved'),
        subtitle: t(
          'imagingOperationFailed',
          'The operation could not be completed. Refresh and check the result before trying again.',
        ),
      });
    } finally {
      finish(controller);
    }
  }, [closeChangeStepStatusModel, stepId, status, t, mutateSteps, start, isCurrent, finish]);

  return (
    <div>
      <ModalHeader closeModal={closeChangeStepStatusModel} title={action} />
      <ModalBody>
        <p>
          {isPerformed
            ? t('changeProcedureStepMessage', 'Confirm that the exam was performed on this patient.')
            : t('changeProcedureStepReject', 'To perform the exam later, you will have to schedule it again.')}
        </p>
      </ModalBody>
      <ModalFooter>
        <Button kind="secondary" onClick={closeChangeStepStatusModel}>
          {t('cancel', 'Cancel')}
        </Button>
        <Button
          kind={isPerformed ? 'primary' : 'danger'}
          onClick={handleChangeStepStatus}
          disabled={isPending || !canWrite}
        >
          {action}
        </Button>
      </ModalFooter>
    </div>
  );
};

export default UpdateProcedureStepStatusModal;
