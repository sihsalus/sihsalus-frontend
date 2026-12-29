import { ModalBody, ModalHeader } from '@carbon/react';
import { formatDatetime, parseDate } from '@openmrs/esm-framework';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { type PatientNote } from '../types';
import styles from './styles.scss';

interface NoteHistoryModalProps {
  close: () => void;
  note: PatientNote;
}

/** Every text that a note has had, from the present one to the first. */
const NoteHistoryModal: React.FC<NoteHistoryModalProps> = ({ close, note }) => {
  const { t } = useTranslation();
  const versions = [
    { note: note.encounterNote, recordedAt: note.lastEditedAt, recordedBy: note.lastEditedBy },
    ...note.editHistory,
  ];

  return (
    <>
      <ModalHeader closeModal={close}>{t('noteEditHistory', 'Note edit history')}</ModalHeader>
      <ModalBody>
        <ul className={styles.notes}>
          {versions.map((version) => (
            <li className={styles.version} key={version.recordedAt}>
              <p className={styles.noteDetails}>
                {[version.recordedBy, formatDatetime(parseDate(version.recordedAt))].filter(Boolean).join(' · ')}
              </p>
              <p className={styles.noteText}>{version.note}</p>
            </li>
          ))}
        </ul>
      </ModalBody>
    </>
  );
};

export default NoteHistoryModal;
