import { Button, InlineLoading, ModalBody, ModalFooter, ModalHeader } from '@carbon/react';
import { getCoreTranslation, showSnackbar } from '@openmrs/esm-framework';
import { InlineNotice } from '@openmrs/esm-patient-common-lib';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatMonth } from '../dates';
import { groupByPerson, type Shift } from '../roster';
import { publishShifts } from '../roster.resource';
import styles from './publish-roster.scss';

interface PublishRosterModalProps {
  close: () => void;
  month: string;
  onPublished: () => void;
  shifts: Array<Shift>;
}

/** How many people are published at the same time. */
const groupSize = 5;

/** Publishes the drafts that are in the page. Each person is saved apart, so it says who is missing if something fails. */
const PublishRosterModal: React.FC<PublishRosterModalProps> = ({ close, month, onPublished, shifts }) => {
  const { t } = useTranslation();
  const [pending, setPending] = useState(() => groupByPerson(shifts));
  const [people] = useState(pending.length);
  const [isPublishing, setIsPublishing] = useState(false);
  const [notice, setNotice] = useState('');

  const publish = async () => {
    setIsPublishing(true);
    setNotice('');
    let missing = pending;
    const refused: typeof pending = [];
    while (missing.length) {
      const group = missing.slice(0, groupSize);
      const answers = await Promise.allSettled(
        group.map((person) =>
          publishShifts(
            month,
            person.uuid,
            person.shifts.map(({ id }) => id),
          ),
        ),
      );
      refused.push(...group.filter((_person, index) => answers[index].status === 'rejected'));
      missing = missing.slice(groupSize);
      setPending([...refused, ...missing]);
    }
    onPublished();
    if (refused.length) {
      setNotice(refused.map(({ name }) => name).join(', '));
      setIsPublishing(false);
      return;
    }
    showSnackbar({ kind: 'success', subtitle: formatMonth(month), title: t('rosterPublished', 'Rol publicado') });
    close();
  };

  return (
    <>
      <ModalHeader
        closeModal={close}
        title={t('publishRosterOf', '¿Publicar el rol de {{month}}?', {
          interpolation: { escapeValue: false },
          month: formatMonth(month),
        })}
      />
      <ModalBody>
        <p>
          {t('publishExplanation', 'Pasarán de borrador a publicados {{shifts}} turnos de {{people}} profesionales.', {
            people,
            shifts: shifts.length,
          })}
        </p>
        {notice ? (
          <div className={styles.notice}>
            <InlineNotice kind="error" subtitle={notice} title={t('notPublished', 'No se pudo publicar el rol de')} />
          </div>
        ) : null}
      </ModalBody>
      <ModalFooter>
        <Button disabled={isPublishing} kind="secondary" onClick={close}>
          {getCoreTranslation('cancel')}
        </Button>
        <Button disabled={isPublishing} onClick={publish}>
          {isPublishing ? (
            <InlineLoading
              description={t('publishing', 'Publicando: {{done}} de {{people}}', {
                done: people - pending.length,
                people,
              })}
            />
          ) : (
            t('publish', 'Publicar')
          )}
        </Button>
      </ModalFooter>
    </>
  );
};

export default PublishRosterModal;
