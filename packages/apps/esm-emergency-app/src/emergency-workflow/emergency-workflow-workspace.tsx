/**
 * Emergency Workflow Workspace
 *
 * Simplified workspace with 2 states:
 * 1. REGISTRO - Patient search/registration + initial priority + send to queue
 * 2. CONFIRMACION - Success summary with options to register another or close
 */

import { type DefaultWorkspaceProps, getUserFacingErrorMessage, showSnackbar, useConfig } from '@openmrs/esm-framework';
import { safeCopyFinanciadorToVisit } from '@openmrs/esm-patient-common-lib';
import React, { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type Config } from '../config-schema';
import {
  createEmergencyQueueEntry,
  EMERGENCY_QUEUE_ENTRY_CREATION_AMBIGUOUS,
  EMERGENCY_QUEUE_ENTRY_CREATION_CONFLICT,
  EMERGENCY_QUEUE_ENTRY_CREATION_UNVERIFIED,
  useMutateEmergencyQueueEntries,
} from '../resources/emergency.resource';
import { type InitialPriority } from './components/initial-priority-selector.component';
import styles from './emergency-workflow-workspace.scss';
import { EMERGENCY_LOCATION_UNAVAILABLE, useEmergencyVisit } from './hooks/useEmergencyVisit';
import PatientSearchRegistration from './patient-search-registration.component';
import { ConfirmationStep } from './steps';
import { type SearchedPatient, type WorkflowState, WorkflowStep } from './types';

interface EmergencyWorkflowWorkspaceProps extends DefaultWorkspaceProps {
  selectedPatientUuid?: string;
  patientUuid?: string;
}

const EmergencyWorkflowWorkspace: React.FC<EmergencyWorkflowWorkspaceProps> = ({ closeWorkspace }) => {
  const { t } = useTranslation();
  const config = useConfig<Config>();
  const { getOrCreateEmergencyVisit } = useEmergencyVisit();
  const { mutateEmergencyQueueEntries } = useMutateEmergencyQueueEntries();

  const [workflowState, setWorkflowState] = useState<WorkflowState>({
    currentStep: WorkflowStep.REGISTRO,
  });

  /**
   * Handler when patient is selected/registered AND priority chosen.
   * Creates visit + queue entry, then transitions to confirmation.
   */
  const handlePatientQueued = useCallback(
    async (patientUuid: string, patientData: SearchedPatient, initialClassification: InitialPriority) => {
      // 1. Get the visit ready
      let visitUuid: string | null;
      try {
        visitUuid = await getOrCreateEmergencyVisit(
          patientUuid,
          patientData.emergencyRegistrationContext?.arrivalDateTime,
          patientData.emergencyRegistrationContext?.administrativeNotes,
        );
      } catch (error: unknown) {
        showSnackbar({
          title: t('errorCreatingVisit', 'Error al crear visita'),
          subtitle: getUserFacingErrorMessage(
            error,
            t('couldNotPrepareEmergencyVisit', 'No se pudo preparar una visita segura para la atención de emergencia.'),
            {
              codeMessages: {
                [EMERGENCY_LOCATION_UNAVAILABLE]: t(
                  'emergencyLocationNotConfigured',
                  'No se configuró la UPSS operativa de emergencia.',
                ),
              },
              logContext: 'Get or create emergency visit',
            },
          ),
          kind: 'error',
        });
        return;
      }
      // The visit that the patient has in another service stays open: nothing else changes.
      if (!visitUuid) return;

      // 2. Copy financiador persona→visita. Fire-and-forget: la atención de
      // emergencia no se condiciona a ningún trámite administrativo (Ley 27604),
      // así que un fallo aquí nunca bloquea el encolado.
      void safeCopyFinanciadorToVisit({ patientUuid, visitUuid }).then((result) => {
        if (!result.ok) {
          showSnackbar({
            title: t('financiadorCopyFailed', 'No se pudo registrar el seguro en la visita'),
            subtitle: t('financiadorCopyFailedSubtitle', 'Admisión puede completarlo más tarde. La atención continúa.'),
            kind: 'warning',
            isLowContrast: true,
          });
        }
      });

      // 3. Create queue entry. Emergencia → directo a atención con Prioridad I; Urgencia → a esperar el triaje
      const isDirectEmergency = initialClassification === 'emergency';
      try {
        await createEmergencyQueueEntry(
          patientUuid,
          visitUuid,
          isDirectEmergency ? config.concepts.priorityIConceptUuid : config.concepts.urgencyConceptUuid,
          isDirectEmergency ? config.queueStatuses.inServiceUuid : config.queueStatuses.waitingUuid,
          isDirectEmergency ? config.emergencyAttentionQueueUuid : config.emergencyTriageQueueUuid,
        );
      } catch (error: unknown) {
        const alreadyInQueue = t(
          'patientAlreadyInQueue',
          'El paciente ya está en una cola de emergencia. Búsquelo en la lista.',
        );
        // The visit already exists at this point; retrying the flow reuses it and
        // only re-attempts the queue entry, so no rollback is needed.
        showSnackbar({
          title: t('errorCreatingQueueEntry', 'Error al agregar a la cola'),
          subtitle: getUserFacingErrorMessage(
            error,
            t(
              'queueEntryFailedVisitKept',
              'La visita quedó registrada pero el paciente no entró a la cola. Vuelva a intentarlo.',
            ),
            {
              codeMessages: {
                [EMERGENCY_QUEUE_ENTRY_CREATION_AMBIGUOUS]: alreadyInQueue,
                [EMERGENCY_QUEUE_ENTRY_CREATION_CONFLICT]: alreadyInQueue,
                [EMERGENCY_QUEUE_ENTRY_CREATION_UNVERIFIED]: t(
                  'queueEntryUnverified',
                  'No se pudo confirmar el ingreso a la cola. Revise la lista antes de volver a intentarlo.',
                ),
              },
              logContext: 'Create emergency queue entry after visit',
            },
          ),
          kind: 'error',
        });
        return;
      } finally {
        // Queue tables refresh in both apps, also when the patient turns out to be in one of them
        void mutateEmergencyQueueEntries();
      }

      // 4. Transition to confirmation
      setWorkflowState({ currentStep: WorkflowStep.CONFIRMACION, patientData, initialClassification });
    },
    [t, config, getOrCreateEmergencyVisit, mutateEmergencyQueueEntries],
  );

  const handleRegisterAnother = useCallback(() => {
    setWorkflowState({
      currentStep: WorkflowStep.REGISTRO,
    });
  }, []);

  const renderCurrentStep = () => {
    switch (workflowState.currentStep) {
      case WorkflowStep.REGISTRO:
        return <PatientSearchRegistration onPatientQueued={handlePatientQueued} />;
      case WorkflowStep.CONFIRMACION:
        return (
          <ConfirmationStep
            workflowState={workflowState}
            onRegisterAnother={handleRegisterAnother}
            onClose={closeWorkspace}
          />
        );
      default:
        return null;
    }
  };

  return <div className={styles.workspace}>{renderCurrentStep()}</div>;
};

export default EmergencyWorkflowWorkspace;
