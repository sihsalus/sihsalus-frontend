import { Layer, OverflowMenu, OverflowMenuItem } from '@carbon/react';
import {
  formatDatetime,
  getCoreTranslation,
  getUserFacingErrorMessage,
  isDesktop,
  parseDate,
  showModal,
  showSnackbar,
  useLayoutType,
} from '@openmrs/esm-framework';
import { FormButton, type FormNotice, InlineNotice, TextAreaField } from '@openmrs/esm-patient-common-lib';
import React, { useId, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { asWritten } from '../../../constant';
import { editPatientNote, maxNoteLength } from '../notes.resource';
import { type PatientNote } from '../types';
import styles from './styles.scss';

interface InPatientNoteProps {
  /** Whether it can be changed or deleted now. */
  canEdit: boolean;
  isBeingEdited: boolean;
  mutatePatientNotes: () => void;
  note: PatientNote;
  onEdit: () => void;
  onEditEnd: () => void;
}

/**
 * A note of the visit of a patient, which may have been written somewhere else. Only those that were written on a ward
 * can be changed or deleted from here.
 */
const InPatientNote: React.FC<InPatientNoteProps> = ({
  canEdit,
  isBeingEdited,
  mutatePatientNotes,
  note,
  onEdit,
  onEditEnd,
}) => {
  const { t } = useTranslation();
  const menuNameId = useId();
  const size = isDesktop(useLayoutType()) ? 'md' : 'lg';
  const recordedAt = formatDatetime(parseDate(note.encounterNoteRecordedAt));
  const menuName = t('noteOptions', 'More options for the note of {{date}}', { date: recordedAt, ...asWritten });

  if (isBeingEdited) {
    return (
      <li className={styles.note}>
        <NoteEditor mutatePatientNotes={mutatePatientNotes} note={note} onEditEnd={onEditEnd} />
      </li>
    );
  }

  const open = (modalName: string, props: object) => {
    const close = showModal(modalName, { ...props, close: () => close() });
  };

  return (
    <li className={styles.note}>
      <div className={styles.noteHeader}>
        <p className={styles.noteDetails}>{[note.encounterProvider, recordedAt].filter(Boolean).join('\u00a0· ')}</p>
        {canEdit || note.isEdited ? (
          <Layer className={styles.noteMenu}>
            <span hidden id={menuNameId}>
              {menuName}
            </span>
            <OverflowMenu
              align="left"
              aria-label={menuName}
              aria-labelledby={menuNameId}
              flipped
              iconDescription={t('moreOptions', 'More options')}
              size={size}
            >
              {canEdit ? (
                <OverflowMenuItem className={styles.menuItem} itemText={getCoreTranslation('edit')} onClick={onEdit} />
              ) : null}
              {note.isEdited ? (
                <OverflowMenuItem
                  className={styles.menuItem}
                  itemText={t('viewEditHistory', 'View edit history')}
                  onClick={() => open('note-history-modal', { note })}
                />
              ) : null}
              {canEdit ? (
                <OverflowMenuItem
                  className={styles.menuItem}
                  hasDivider
                  isDelete
                  itemText={getCoreTranslation('delete')}
                  onClick={() =>
                    open('delete-note-modal', { encounterUuid: note.encounterUuid, onDelete: mutatePatientNotes })
                  }
                />
              ) : null}
            </OverflowMenu>
          </Layer>
        ) : null}
      </div>
      <p className={styles.noteText}>{note.encounterNote}</p>
      {note.isEdited ? (
        <p className={styles.noteDetails}>
          {t('lastEditedBy', 'Edited by {{name}}, {{date}}', {
            date: formatDatetime(parseDate(note.lastEditedAt)),
            name: note.lastEditedBy,
            ...asWritten,
          })}
        </p>
      ) : null}
    </li>
  );
};

const NoteEditor: React.FC<Pick<InPatientNoteProps, 'mutatePatientNotes' | 'note' | 'onEditEnd'>> = ({
  mutatePatientNotes,
  note,
  onEditEnd,
}) => {
  const { t } = useTranslation();
  const [refusal, setRefusal] = useState<FormNotice | null>(null);
  const { control, formState, handleSubmit } = useForm({ defaultValues: { text: note.encounterNote } });

  const save = handleSubmit(async ({ text }) => {
    const correctedText = text.trim();
    setRefusal(null);
    try {
      if (correctedText !== note.encounterNote.trim()) {
        await editPatientNote(note.obsUuid, correctedText);
        showSnackbar({ kind: 'success', title: t('visitNoteSaved', 'Patient note saved') });
        mutatePatientNotes();
      }
      onEditEnd();
    } catch (failure) {
      setRefusal({
        reason: getUserFacingErrorMessage(
          failure,
          t('patientNoteSaveErrorMessage', 'No se pudo guardar la nota. Intente nuevamente.'),
          { logContext: `Edit inpatient note ${note.obsUuid}` },
        ),
        title: t('patientNoteSaveError', 'Error saving patient note'),
      });
    }
  });

  return (
    <form className={styles.editor} noValidate onSubmit={save}>
      <TextAreaField
        control={control}
        label={t('editNote', 'Edit note')}
        maxCount={maxNoteLength}
        name="text"
        rows={6}
        rules={{
          validate: (text) => (text.trim() ? true : t('clinicalNoteErrorMessage', 'Clinical note is required')),
        }}
      />
      {refusal ? <InlineNotice kind="error" subtitle={refusal.reason} title={refusal.title} /> : null}
      <div className={styles.editorButtons}>
        <FormButton disabled={formState.isSubmitting} kind="secondary" onClick={onEditEnd}>
          {getCoreTranslation('cancel')}
        </FormButton>
        <FormButton disabled={formState.isSubmitting} isWorking={formState.isSubmitting} type="submit">
          {t('saveNote', 'Save note')}
        </FormButton>
      </div>
    </form>
  );
};

export default InPatientNote;
