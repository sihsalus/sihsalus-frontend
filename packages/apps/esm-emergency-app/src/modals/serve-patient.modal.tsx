/**
 * Confirms who is going to be attended, tells everybody that they already are and opens the form:
 * the one for triage or, after it, the one for the attention.
 */

import { Button, InlineNotification, ModalBody, ModalFooter, ModalHeader } from '@carbon/react';
import { getUserFacingErrorMessage, launchWorkspace, showSnackbar, useConfig } from '@openmrs/esm-framework';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PatientSummary } from '../components/patient-summary.component';
import type { Config } from '../config-schema';
import { WORKSPACES } from '../constants';
import { useTriageForm } from '../emergency-workflow/hooks/useTriageForm';
import {
  type EmergencyQueueEntry,
  updateEmergencyQueueEntry,
  useMutateEmergencyQueueEntries,
} from '../resources/emergency.resource';
import { isBeforeAttention } from '../utils/stage';

interface ServePatientModalProps {
  queueEntry: EmergencyQueueEntry;
  closeModal: () => void;
}

const ServePatientModal: React.FC<ServePatientModalProps> = ({ queueEntry, closeModal }) => {
  const { t } = useTranslation();
  const config = useConfig<Config>();
  const { inServiceUuid } = config.queueStatuses;
  const { mutateEmergencyQueueEntries } = useMutateEmergencyQueueEntries();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [openingFailed, setOpeningFailed] = useState(false);
  const pendingRef = useRef(false);
  const statusUpdatedFor = useRef<string>();
  const activeEntry = useRef<string>(queueEntry.uuid);
  useEffect(() => {
    activeEntry.current = queueEntry.uuid;
    setOpeningFailed(false);
    return () => {
      activeEntry.current = undefined;
    };
  }, [queueEntry.uuid]);
  const openTriageForm = useTriageForm(queueEntry);

  const needsTriage = isBeforeAttention(queueEntry, config);

  const handleServe = useCallback(async () => {
    if (pendingRef.current) return;
    pendingRef.current = true;
    setIsSubmitting(true);
    setOpeningFailed(false);
    try {
      if (statusUpdatedFor.current !== queueEntry.uuid && queueEntry.status?.uuid !== inServiceUuid) {
        try {
          const response = await updateEmergencyQueueEntry(queueEntry.uuid, { statusUuid: inServiceUuid });
          // null means the resource reconciled the update as already applied.
          if (
            response !== null &&
            (!response || !Number.isFinite(response.status) || response.status < 200 || response.status >= 300)
          ) {
            throw new Error('Queue update was not confirmed.');
          }
          statusUpdatedFor.current = queueEntry.uuid;
        } catch (error) {
          if (activeEntry.current === queueEntry.uuid) {
            showSnackbar({
              title: t('errorServingPatient', 'Error al atender paciente'),
              kind: 'error',
              subtitle: getUserFacingErrorMessage(
                error,
                t('errorServingPatientMessage', 'No se pudo iniciar la atención. Intente nuevamente.'),
                { logContext: 'Serve emergency patient' },
              ),
            });
          }
          return;
        }
        // Refresh failure is independent of the confirmed update and workspace opening.
        void Promise.resolve()
          .then(() => mutateEmergencyQueueEntries())
          .catch(() => {
            if (activeEntry.current === queueEntry.uuid) {
              showSnackbar({
                kind: 'warning',
                title: t('emergencyQueueRefreshFailed', 'No se pudo actualizar la vista de la cola'),
                subtitle: t(
                  'emergencyQueueRefreshFailedMessage',
                  'El cambio se guardó. Actualice la cola para ver su estado actual.',
                ),
              });
            }
          });
      }
      if (activeEntry.current !== queueEntry.uuid) return;
      try {
        if (needsTriage) {
          if (!(await openTriageForm())) throw new Error('Workspace opening was not completed.');
        } else {
          // The legacy launcher returns void; synchronous launch failures are recoverable here.
          launchWorkspace(WORKSPACES.ATTENTION_FORM, { queueEntry });
        }
      } catch {
        if (activeEntry.current === queueEntry.uuid) setOpeningFailed(true);
        return;
      }
      if (activeEntry.current !== queueEntry.uuid) return;
      closeModal();
    } finally {
      pendingRef.current = false;
      if (activeEntry.current) setIsSubmitting(false);
    }
  }, [queueEntry, inServiceUuid, needsTriage, openTriageForm, mutateEmergencyQueueEntries, closeModal, t]);

  const startTriage = t('startTriage', 'Iniciar triaje');
  const closeWhenIdle = () => {
    if (!pendingRef.current) closeModal();
  };

  return (
    <>
      <ModalHeader
        closeModal={closeWhenIdle}
        iconDescription={t('close', 'Cerrar')}
        title={needsTriage ? startTriage : t('servePatient', 'Atender paciente')}
      />
      <ModalBody>
        {openingFailed && (
          <InlineNotification
            kind="warning"
            hideCloseButton
            title={t('emergencyWorkspaceOpeningFailed', 'No se pudo abrir el formulario')}
            subtitle={t(
              'emergencyWorkspaceOpeningFailedMessage',
              'El paciente permanece en atención. Reintente abrir el formulario para continuar.',
            )}
          />
        )}
        <PatientSummary patient={queueEntry.patient} />
      </ModalBody>
      <ModalFooter>
        <Button kind="secondary" onClick={closeWhenIdle} disabled={isSubmitting}>
          {t('cancel', 'Cancelar')}
        </Button>
        <Button onClick={handleServe} disabled={isSubmitting}>
          {openingFailed
            ? t('emergencyWorkspaceRetry', 'Reintentar abrir formulario')
            : needsTriage
              ? startTriage
              : t('serve', 'Atender')}
        </Button>
      </ModalFooter>
    </>
  );
};

export default ServePatientModal;
