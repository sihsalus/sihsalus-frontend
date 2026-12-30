import {
  Button,
  InlineLoading,
  ModalBody,
  ModalFooter,
  ModalHeader,
  RadioButton,
  RadioButtonGroup,
} from '@carbon/react';
import { showSnackbar } from '@openmrs/esm-framework';
import React, { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { deleteStudy, useStudiesByPatient } from '../../api';
import { useImagingOperation } from '../utils/use-imaging-operation';

interface DeleteStudyModalProps {
  closeDeleteModal: () => void;
  studyId: number;
  patientUuid: string;
}

const DeleteStudyModal: React.FC<DeleteStudyModalProps> = ({ closeDeleteModal, studyId, patientUuid }) => {
  const { t } = useTranslation();
  const { mutate } = useStudiesByPatient(patientUuid);
  const {
    start,
    isCurrent,
    finish,
    isPending: isDeleting,
    canWrite,
  } = useImagingOperation(`${patientUuid}:${studyId}`);
  const [selectedOption, setSelectedOption] = useState('openmrs');

  const handleDelete = useCallback(async () => {
    const controller = start();
    if (!controller) return;
    try {
      const response = await deleteStudy(studyId, selectedOption, controller);
      if (response.ok && isCurrent(controller)) {
        void Promise.resolve()
          .then(() => mutate())
          .catch(() => {
            /* The patient study list exposes refresh errors. */
          });
        closeDeleteModal();
        showSnackbar({
          isLowContrast: true,
          kind: 'success',
          title: t('studyDeleted', 'Study is deleted'),
        });
      }
    } catch {
      if (!isCurrent(controller)) return;
      showSnackbar({
        isLowContrast: false,
        kind: 'error',
        title: t('errorDeletingStudy', 'An error occurred while deleting the study'),
        subtitle: t(
          'imagingOperationFailed',
          'The operation could not be completed. Refresh and check the result before trying again.',
        ),
      });
    } finally {
      finish(controller);
    }
  }, [closeDeleteModal, studyId, mutate, t, selectedOption, start, isCurrent, finish]);

  return (
    <div>
      <ModalHeader closeModal={closeDeleteModal} title={t('deletePatientStudy', 'Delete study')} />
      <ModalBody>
        <RadioButtonGroup
          legendText={t('deleteModalConfirmationTextStudy', 'Where do you want to delete it from?')}
          name="delete-study-option"
          onChange={(value) => setSelectedOption(String(value))}
          orientation="vertical"
          valueSelected={selectedOption}
        >
          <RadioButton
            value="openmrs"
            id="openmrs"
            labelText={t('deleteFromOpenMRS', 'Only from SIHSALUS. The images stay on the imaging server.')}
          />
          <RadioButton
            value="openmrsOrthanc"
            id="openmrsOrthanc"
            labelText={t(
              'deleteFromOrthancOpenMRS',
              'From SIHSALUS and the imaging server. The images are lost and cannot be recovered.',
            )}
          />
        </RadioButtonGroup>
      </ModalBody>
      <ModalFooter>
        <Button kind="secondary" onClick={closeDeleteModal}>
          {t('cancel', 'Cancel')}
        </Button>
        <Button kind="danger" onClick={handleDelete} disabled={isDeleting || !canWrite}>
          {isDeleting ? (
            <InlineLoading description={t('deleting', 'Deleting') + '...'} />
          ) : (
            <span>{t('delete', 'Delete')}</span>
          )}
        </Button>
      </ModalFooter>
    </div>
  );
};

export default DeleteStudyModal;
