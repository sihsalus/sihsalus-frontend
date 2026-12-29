import { Button, ModalBody, ModalFooter, ModalHeader } from '@carbon/react';
import { getCoreTranslation, getUserFacingErrorMessage, showSnackbar } from '@openmrs/esm-framework';
import { type FormNotice, InlineNotice } from '@openmrs/esm-patient-common-lib';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { deleteEncounter } from '../../../ward.resource';

interface DeleteEncounterConfirmationProps {
  close: () => void;
  encounterUuid: string;
  onDelete?: () => void;
}

const DeleteEncounterConfirmation: React.FC<DeleteEncounterConfirmationProps> = ({
  close,
  encounterUuid,
  onDelete,
}) => {
  const { t } = useTranslation();
  const [isDeleting, setIsDeleting] = useState(false);
  const [refusal, setRefusal] = useState<FormNotice | null>(null);

  const handleDelete = async () => {
    setIsDeleting(true);
    setRefusal(null);
    try {
      await deleteEncounter(encounterUuid);
      showSnackbar({ kind: 'success', title: t('noteDeletedSuccessfully', 'Note deleted successfully') });
      onDelete?.();
      close();
    } catch (failure) {
      setRefusal({
        reason: getUserFacingErrorMessage(
          failure,
          t('errorDeletingNoteMessage', 'No se pudo eliminar la nota. Intente nuevamente.'),
          { logContext: `Delete inpatient note encounter ${encounterUuid}` },
        ),
        title: t('errorDeletingNote', 'Error deleting note'),
      });
      setIsDeleting(false);
    }
  };

  return (
    <>
      <ModalHeader closeModal={close}>{t('deleteNoteQuestion', 'Delete this note?')}</ModalHeader>
      <ModalBody>
        {refusal ? <InlineNotice kind="error" subtitle={refusal.reason} title={refusal.title} /> : null}
        <p>{t('deleteNoteConfirmationText', "This action can't be undone.")}</p>
      </ModalBody>
      <ModalFooter>
        <Button kind="secondary" onClick={close}>
          {getCoreTranslation('cancel')}
        </Button>
        <Button disabled={isDeleting} kind="danger" onClick={handleDelete}>
          {getCoreTranslation('delete')}
        </Button>
      </ModalFooter>
    </>
  );
};

export default DeleteEncounterConfirmation;
