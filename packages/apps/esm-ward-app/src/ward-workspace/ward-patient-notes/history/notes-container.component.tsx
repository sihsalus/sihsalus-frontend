import { SkeletonText } from '@carbon/react';
import { FormSection, InlineNotice } from '@openmrs/esm-patient-common-lib';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type PatientNote } from '../types';
import InPatientNote from './note.component';
import styles from './styles.scss';

interface PatientNotesHistoryProps {
  /** The type of the notes that whoever is signed in can change, if they can change any. */
  editableEncounterTypeUuid?: string | null;
  errorFetchingPatientNotes?: Error;
  isLoading: boolean;
  mutatePatientNotes: () => void;
  onEditingChange: (isEditing: boolean) => void;
  patientNotes: Array<PatientNote>;
}

/** The notes of the visit of a patient, from the last one to the first. One of them can be edited at a time. */
const PatientNotesHistory: React.FC<PatientNotesHistoryProps> = ({
  editableEncounterTypeUuid,
  errorFetchingPatientNotes: failure,
  isLoading,
  mutatePatientNotes,
  onEditingChange,
  patientNotes,
}) => {
  const { t } = useTranslation();
  const [editedNoteUuid, setEditedNoteUuid] = useState<string | null>(null);

  const edit = (obsUuid: string | null) => {
    setEditedNoteUuid(obsUuid);
    onEditingChange(Boolean(obsUuid));
  };

  return (
    <div className={styles.history}>
      <FormSection title={t('previousNotes', 'Previous notes')}>
        {failure ? (
          <InlineNotice
            kind="error"
            subtitle={t('patientNotesDidntLoadHelp', 'Close this panel and open it again in a moment.')}
            title={t('patientNotesDidntLoad', "Patient notes didn't load")}
          />
        ) : null}
        {isLoading ? (
          <div aria-busy="true" className={styles.note}>
            <SkeletonText lineCount={3} paragraph />
          </div>
        ) : null}
        {!isLoading && !failure && !patientNotes.length ? (
          <p className={styles.noNotes}>{t('noNotes', 'There are no notes in this visit yet')}</p>
        ) : null}
        {patientNotes.length ? (
          <ul className={styles.notes}>
            {patientNotes.map((note) => (
              <InPatientNote
                canEdit={note.encounterTypeUuid === editableEncounterTypeUuid && !editedNoteUuid}
                isBeingEdited={note.obsUuid === editedNoteUuid}
                key={note.obsUuid}
                mutatePatientNotes={mutatePatientNotes}
                note={note}
                onEdit={() => edit(note.obsUuid)}
                onEditEnd={() => edit(null)}
              />
            ))}
          </ul>
        ) : null}
      </FormSection>
    </div>
  );
};

export default PatientNotesHistory;
