import { Button, ModalBody, ModalFooter, ModalHeader } from '@carbon/react';
import { getUserFacingErrorMessage, showSnackbar } from '@openmrs/esm-framework';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PatientSummary } from '../components/patient-summary.component';
import {
  type EmergencyQueueEntry,
  endEmergencyQueueEntry,
  useMutateEmergencyQueueEntries,
} from '../resources/emergency.resource';
import styles from './remove-queue-entries.modal.scss';

interface RemoveQueueEntriesModalProps {
  closeModal: () => void;
  queueEntries: Array<EmergencyQueueEntry>;
}

/** Takes one or several patients out of the list, for whoever left without being attended. */
const RemoveQueueEntriesModal: React.FC<RemoveQueueEntriesModalProps> = ({ closeModal, queueEntries }) => {
  const { t } = useTranslation();
  const { mutateEmergencyQueueEntries } = useMutateEmergencyQueueEntries();
  const [isSaving, setIsSaving] = useState(false);
  const count = queueEntries.length;

  const remove = async () => {
    setIsSaving(true);
    // If one fails, the others have been removed anyway.
    const results = await Promise.allSettled(queueEntries.map(({ uuid }) => endEmergencyQueueEntry(uuid)));
    const failures = results.filter((result): result is PromiseRejectedResult => result.status === 'rejected');
    void mutateEmergencyQueueEntries();
    closeModal();

    if (failures.length === 0) {
      showSnackbar({
        kind: 'success',
        title: t('patientsRemoved', '{{count}} pacientes retirados de la cola', { count }),
      });
    } else {
      showSnackbar({
        kind: failures.length < count ? 'warning' : 'error',
        title: t('patientsNotRemoved', 'No se retiró a {{count}} pacientes', { count: failures.length }),
        subtitle: getUserFacingErrorMessage(
          failures[0].reason,
          t('checkListAndTryAgain', 'Revise la lista e intente nuevamente.'),
          { logContext: 'Remove patients from the emergency queue' },
        ),
      });
    }
  };

  return (
    <>
      <ModalHeader
        closeModal={closeModal}
        iconDescription={t('close', 'Cerrar')}
        title={t('removeFromQueue', 'Retirar de la cola')}
      />
      <ModalBody>
        <div className={styles.body}>
          {count === 1 ? (
            <PatientSummary patient={queueEntries[0].patient} />
          ) : (
            <p className={styles.count}>{t('patientCount', '{{count}} pacientes', { count })}</p>
          )}
          <p>
            {t(
              'removeFromQueueExplanation',
              'Dejarán de aparecer en Emergencia. Sus visitas siguen abiertas y no se registra una atención.',
              { count },
            )}
          </p>
        </div>
      </ModalBody>
      <ModalFooter>
        <Button kind="secondary" onClick={closeModal}>
          {t('cancel', 'Cancelar')}
        </Button>
        <Button disabled={isSaving} kind="danger" onClick={remove}>
          {t('removePatients', 'Retirar')}
        </Button>
      </ModalFooter>
    </>
  );
};

export default RemoveQueueEntriesModal;
