import { Button, OverflowMenu, OverflowMenuItem } from '@carbon/react';
import {
  getUserFacingErrorMessage,
  isDesktop,
  launchWorkspace2,
  navigate,
  showModal,
  showSnackbar,
  useConfig,
  useLayoutType,
  userHasAccess,
  useSession,
} from '@openmrs/esm-framework';
import {
  canCopyFinanciadorToVisit,
  fetchFreshPatientVitalStatus,
  isTriageFinancingEligible,
} from '@openmrs/esm-patient-common-lib';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ConfigObject } from '../../config-schema';
import { serviceQueuesPatientVitalsWorkspace } from '../../constants';
import { useMutateQueueEntries } from '../../hooks/useQueueEntries';
import { getObstetricCareMode } from '../../obstetric-care/obstetric-care.resource';
import ObstetricCareActions from '../../obstetric-care/obstetric-care-actions.component';
import { canTransitionServiceQueueEntries, canTriageQueuePatients } from '../../permissions';
import {
  getAppointmentTriageConfig,
  revalidateCurrentSisState,
  transitionTriagedPatient,
} from '../../triage-workflow/triage-workflow.resource';
import { type QueueTableCellComponentProps, type QueueTableColumnFunction } from '../../types';

import styles from './queue-table-action-cell.scss';

export function QueueTableActionCell({ queueEntry }: QueueTableCellComponentProps) {
  const { t } = useTranslation();
  const layout = useLayoutType();
  const session = useSession();
  const config = useConfig<ConfigObject>();
  const obstetricCareMode = getObstetricCareMode(queueEntry, config.obstetricCare);
  const canTransition = canTransitionServiceQueueEntries(session?.user);
  const canTriage = canTriageQueuePatients(session?.user);
  const isTriageConfigLoading = queueEntry.workflow?.triageState === 'loading';
  const isTriageQueue = Boolean(queueEntry.workflow?.isTriageQueue);
  const patientPerson = queueEntry.patient?.person as { dead?: boolean; deathDate?: string | null } | undefined;
  const isDeceasedPatient = Boolean(patientPerson?.dead || patientPerson?.deathDate);
  // Solo se pide Caja cuando la cobertura se pudo LEER y no es elegible para
  // triaje (SIS vigente o un financiador no-SIS explícito).
  // Mientras carga o si la lectura falla, no se afirma que el paciente no
  // tiene cobertura: se muestra el boton de triaje deshabilitado.
  const isSisStateResolved = Boolean(queueEntry.workflow?.isSisStateResolved);
  const requiresCashier =
    isTriageQueue && isSisStateResolved && !isTriageFinancingEligible(queueEntry.workflow?.sisState);
  const isAwaitingSisState = isTriageQueue && !isSisStateResolved;
  const canOpenBilling = userHasAccess('app:home.facturacion', session?.user);
  const canPerformTriage =
    isTriageQueue && !isDeceasedPatient && !requiresCashier && canTriage && Boolean(queueEntry.visit?.uuid);
  const [isSubmittingTriage, setIsSubmittingTriage] = useState(false);
  // El estado deshabilita el botón recién en el siguiente render. Estas refs
  // se marcan antes del primer `await` y frenan, en el mismo tick, un segundo
  // clic y un segundo pase del mismo paciente.
  const submittingTriage = useRef(false);
  const routingTriage = useRef(false);
  const { mutateQueueEntries } = useMutateQueueEntries();

  const transitionAfterTriage = async () => {
    if (routingTriage.current) {
      return;
    }
    routingTriage.current = true;
    try {
      const vitalStatus = await fetchFreshPatientVitalStatus(queueEntry.patient.uuid);
      if (vitalStatus.isDeceased) {
        throw new Error('Triage routing is not permitted for a deceased patient.');
      }
      await transitionTriagedPatient(queueEntry);
      await mutateQueueEntries();
      showSnackbar({
        isLowContrast: true,
        kind: 'success',
        title: t('triageCompleted', 'Triaje realizado'),
        subtitle: t('patientSentToClinicalQueue', 'Paciente en la cola de atención.'),
      });
    } catch (error) {
      showSnackbar({
        isLowContrast: false,
        kind: 'error',
        title: t('triageRoutingFailed', 'Triaje guardado. Pase sin confirmar'),
        subtitle: getUserFacingErrorMessage(
          error,
          t('triageRoutingFailedDescription', 'Actualice Colas y revise la cita antes de reintentar.'),
          { logContext: `Route triaged queue entry ${queueEntry.uuid}` },
        ),
      });
      // El triaje ya quedó guardado aunque el pase falle. Sin este refresco la
      // fila seguiría ofreciendo abrir signos vitales para quien ya los tiene.
      try {
        await mutateQueueEntries();
      } catch {
        // Un refresco fallido no debe tapar el aviso del pase ni salir de aquí
        // como un segundo error.
      }
    } finally {
      routingTriage.current = false;
    }
  };

  const handleTriage = async () => {
    if (submittingTriage.current) {
      return;
    }
    submittingTriage.current = true;
    setIsSubmittingTriage(true);
    try {
      const freshSisState = await revalidateCurrentSisState(queueEntry, canCopyFinanciadorToVisit(session?.user));
      await mutateQueueEntries();
      if (!isTriageFinancingEligible(freshSisState)) {
        handleSendToCashier();
        return;
      }
      const vitalStatus = await fetchFreshPatientVitalStatus(queueEntry.patient.uuid);
      if (vitalStatus.isDeceased) {
        showSnackbar({
          isLowContrast: false,
          kind: 'error',
          title: t('triageUnavailable', 'Triaje no disponible'),
          subtitle: t(
            'deceasedPatientTriageBlocked',
            'No se puede realizar ni derivar el triaje de un paciente fallecido.',
          ),
        });
        return;
      }
      if (queueEntry.workflow?.triageState === 'completed') {
        await transitionAfterTriage();
        return;
      }
      const config = await getAppointmentTriageConfig();
      await launchWorkspace2(
        serviceQueuesPatientVitalsWorkspace,
        {
          encounterTypeUuid: config.triageRouting.encounterTypeUuid,
          locationUuid: config.triageRouting.queueLocationUuid,
          expectedVisitUuid: queueEntry.visit?.uuid,
          onVitalsSaved: async (saved: { patientUuid: string; visitUuid: string; encounterTypeUuid: string }) => {
            if (
              !saved ||
              saved.patientUuid !== queueEntry.patient.uuid ||
              saved.visitUuid !== queueEntry.visit?.uuid ||
              saved.encounterTypeUuid !== config.triageRouting.encounterTypeUuid
            ) {
              showSnackbar({
                isLowContrast: false,
                kind: 'error',
                title: t('triageRoutingStopped', 'Derivación detenida'),
                subtitle: t(
                  'triageContextMismatch',
                  'Los signos guardados no coinciden. Revise el paciente y la consulta.',
                ),
              });
              await mutateQueueEntries();
            } else {
              await transitionAfterTriage();
            }
            return { feedbackHandled: true } as const;
          },
          profile: 'default',
        },
        null,
        { patientUuid: queueEntry.patient.uuid },
      );
    } catch (error) {
      showSnackbar({
        isLowContrast: false,
        kind: 'error',
        title: t('couldNotStartTriage', 'No se pudo iniciar el triaje'),
        subtitle: getUserFacingErrorMessage(
          error,
          t('couldNotStartTriageDescription', 'Revise la consulta y la configuración de colas.'),
          { logContext: `Start triage for queue entry ${queueEntry.uuid}` },
        ),
      });
    } finally {
      submittingTriage.current = false;
      setIsSubmittingTriage(false);
    }
  };

  const handleSendToCashier = () => {
    showSnackbar({
      isLowContrast: true,
      kind: 'warning',
      title: t('triageBlockedByFinancing', 'Triaje bloqueado por financiamiento'),
      subtitle: t('sendPatientToCashierDescription', 'Revise el pago o la cobertura en Caja antes del triaje.'),
    });
    if (canOpenBilling) {
      navigate({ to: `${globalThis.getOpenmrsSpaBase()}home/billing` });
    }
  };

  if (isTriageConfigLoading || (!canTransition && !canPerformTriage && !obstetricCareMode)) {
    return null;
  }

  return (
    <div className={styles.actionsCell}>
      {isTriageQueue && !isDeceasedPatient && requiresCashier ? (
        <Button kind="danger--tertiary" onClick={handleSendToCashier} size={isDesktop(layout) ? 'sm' : 'lg'}>
          {canOpenBilling ? t('sendToCashier', 'Derivar a Caja') : t('requiresCashier', 'Requiere Caja')}
        </Button>
      ) : isTriageQueue && !isDeceasedPatient && canPerformTriage ? (
        <Button
          disabled={isSubmittingTriage || isAwaitingSisState}
          kind="primary"
          onClick={handleTriage}
          size={isDesktop(layout) ? 'sm' : 'lg'}
          title={isAwaitingSisState ? t('verifyingCoverage', 'Verificando cobertura del paciente…') : undefined}
        >
          {queueEntry.workflow.triageState === 'completed'
            ? t('sendToCare', 'Enviar a atención')
            : t('performTriage', 'Realizar triaje')}
        </Button>
      ) : obstetricCareMode && !isDeceasedPatient ? (
        <ObstetricCareActions queueEntry={queueEntry} mode={obstetricCareMode} config={config} />
      ) : canTransition && !isDeceasedPatient ? (
        <Button
          kind="ghost"
          aria-label={t('transition', 'Transition')}
          onClick={() => {
            const dispose = showModal('transition-queue-entry-modal', {
              closeModal: () => dispose(),
              queueEntry,
            });
          }}
          size={isDesktop(layout) ? 'sm' : 'lg'}
        >
          {t('transition', 'Transition')}
        </Button>
      ) : null}
      {canTransition && (
        <OverflowMenu
          aria-label={t('actions', 'Actions')}
          iconDescription={t('actions', 'Actions')}
          size={isDesktop(layout) ? 'sm' : 'lg'}
          align="left"
          flipped
        >
          {!isDeceasedPatient ? (
            <OverflowMenuItem
              className={styles.menuItem}
              aria-label={t('edit', 'Edit')}
              hasDivider
              onClick={() => {
                const dispose = showModal('edit-queue-entry-modal', {
                  closeModal: () => dispose(),
                  queueEntry,
                });
              }}
              itemText={t('edit', 'Edit')}
            />
          ) : null}
          <OverflowMenuItem
            className={styles.menuItem}
            aria-label={t('removePatient', 'Remove patient')}
            hasDivider
            onClick={() => {
              const dispose = showModal('end-queue-entry-modal', {
                closeModal: () => dispose(),
                queueEntry,
                size: 'sm',
              });
            }}
            itemText={t('removePatient', 'Remove patient')}
          />
          {queueEntry.previousQueueEntry == null ? (
            <OverflowMenuItem
              className={styles.menuItem}
              aria-label={t('delete', 'Delete')}
              hasDivider
              isDelete
              onClick={() => {
                const dispose = showModal('void-queue-entry-modal', {
                  closeModal: () => dispose(),
                  queueEntry,
                  size: 'sm',
                });
              }}
              itemText={t('delete', 'Delete')}
            />
          ) : !isDeceasedPatient ? (
            <OverflowMenuItem
              className={styles.menuItem}
              aria-label={t('undoTransition', 'Undo transition')}
              hasDivider
              isDelete
              onClick={() => {
                const dispose = showModal('undo-transition-queue-entry-modal', {
                  closeModal: () => dispose(),
                  queueEntry,
                  size: 'sm',
                });
              }}
              itemText={t('undoTransition', 'Undo transition')}
            />
          ) : null}
        </OverflowMenu>
      )}
    </div>
  );
}

export const queueTableActionColumn: QueueTableColumnFunction = (key, header) => ({
  key,
  header,
  CellComponent: QueueTableActionCell,
  getFilterableValue: null,
});
