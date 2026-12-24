/**
 * What can be done with a patient of the queue. The button is the next step:
 *
 * - Waiting -> "Atender"
 * - In triage, without vital signs -> "Triaje"
 * - In triage, with vital signs -> "Asignar prioridad", which sends the patient to the attention
 * - In attention -> "Registrar atención"
 *
 * The menu has the rest.
 */

import { Button, OverflowMenu, OverflowMenuItem } from '@carbon/react';
import {
  getUserFacingErrorMessage,
  isDesktop,
  launchWorkspace,
  navigate,
  restBaseUrl,
  showSnackbar,
  useConfig,
  useLayoutType,
  userHasAccess,
  useSession,
} from '@openmrs/esm-framework';
import React, { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { type Config } from '../../../config-schema';
import { emergencyEditPrivilege, MODALS, WORKSPACES } from '../../../constants';
import { useTriageForm } from '../../../emergency-workflow/hooks/useTriageForm';
import { updateEmergencyQueueEntry, useMutateEmergencyQueueEntries } from '../../../resources/emergency.resource';
import { showQueueEntryModal } from '../../../utils/queue-entry-modal';
import { hasTriageRecord } from '../../../utils/triage';
import styles from './emergency-queue-actions-cell.scss';
import { type EmergencyQueueTableCellProps } from './emergency-queue-name-cell.component';

export const EmergencyQueueActionsCell: React.FC<EmergencyQueueTableCellProps> = ({ queueEntry }) => {
  const { t } = useTranslation();
  const size = isDesktop(useLayoutType()) ? 'sm' : 'lg';
  const config = useConfig<Config>();
  const canEdit = userHasAccess(emergencyEditPrivilege, useSession()?.user);
  const { mutateEmergencyQueueEntries } = useMutateEmergencyQueueEntries();
  const openTriageForm = useTriageForm(queueEntry);

  const isWaiting = queueEntry.status?.uuid === config.queueStatuses.waitingUuid;
  const isInTriageQueue = queueEntry.queue?.uuid === config.emergencyTriageQueueUuid;
  const hasTriage = hasTriageRecord(queueEntry, config);
  const patientName = queueEntry.patient.person?.display || queueEntry.patient.display;
  const menuLabelId = useId();
  const menuLabel = t('moreActionsFor', 'Más acciones para {{name}}', {
    name: patientName,
    interpolation: { escapeValue: false },
  });

  const openAttentionForm = () => launchWorkspace(WORKSPACES.ATTENTION_FORM, { queueEntry });
  const openPriorityModal = () => showQueueEntryModal(MODALS.ASSIGN_PRIORITY, queueEntry);

  const getNextStep = (): { label: string; onClick: () => void } => {
    if (isInTriageQueue && hasTriage) {
      return { label: t('assignPriority', 'Asignar prioridad'), onClick: openPriorityModal };
    }
    if (isWaiting) {
      return {
        label: t('serve', 'Atender'),
        onClick: () => showQueueEntryModal(MODALS.SERVE_PATIENT, queueEntry),
      };
    }
    return isInTriageQueue
      ? { label: t('triage', 'Triaje'), onClick: openTriageForm }
      : { label: t('recordAttention', 'Registrar atención'), onClick: openAttentionForm };
  };
  const nextStep = getNextStep();

  const returnToWaiting = async () => {
    try {
      await updateEmergencyQueueEntry(queueEntry.uuid, { statusUuid: config.queueStatuses.waitingUuid });
      showSnackbar({ kind: 'success', title: t('patientWaitingAgain', 'Paciente en espera') });
    } catch (error) {
      showSnackbar({
        kind: 'error',
        title: t('statusNotChanged', 'No se cambió el estado'),
        subtitle: getUserFacingErrorMessage(error, t('tryAgain', 'Intente nuevamente.'), {
          logContext: 'Return emergency patient to waiting',
        }),
      });
    } finally {
      void mutateEmergencyQueueEntries();
    }
  };

  const printSticker = () => {
    globalThis.open(
      `${globalThis.openmrsBase}${restBaseUrl}/patientdocuments/patientIdSticker?patientUuid=${queueEntry.patient.uuid}&inline=true`,
      '_blank',
    );
  };

  return (
    <div className={styles.actionsCell}>
      {canEdit && (
        <Button kind="ghost" onClick={nextStep.onClick} size={size}>
          {nextStep.label}
        </Button>
      )}
      {/* The tooltip stays short and above the button, so that it does not cover the next step. */}
      <span hidden id={menuLabelId}>
        {menuLabel}
      </span>
      <OverflowMenu
        align="top-end"
        aria-label={menuLabel}
        aria-labelledby={menuLabelId}
        flipped
        iconDescription={t('moreActions', 'Más acciones')}
        size={size}
      >
        {canEdit && isInTriageQueue && !hasTriage && (
          <OverflowMenuItem itemText={t('assignPriority', 'Asignar prioridad')} onClick={openPriorityModal} />
        )}
        {canEdit && isInTriageQueue && hasTriage && (
          <OverflowMenuItem itemText={t('recordVitalSigns', 'Registrar signos vitales')} onClick={openTriageForm} />
        )}
        {canEdit && !isInTriageQueue && !hasTriage && (
          <OverflowMenuItem itemText={t('completeTriage', 'Completar triaje')} onClick={openTriageForm} />
        )}
        {canEdit && !isInTriageQueue && (
          <OverflowMenuItem itemText={t('changePriority', 'Cambiar prioridad')} onClick={openPriorityModal} />
        )}
        {canEdit && !isWaiting && (
          <OverflowMenuItem itemText={t('returnToWaiting', 'Devolver a espera')} onClick={returnToWaiting} />
        )}
        <OverflowMenuItem
          itemText={t('viewChart', 'Ver historia clínica')}
          onClick={() =>
            navigate({ to: `${globalThis.spaBase}/patient/${queueEntry.patient.uuid}/chart/Patient%20Summary` })
          }
        />
        <OverflowMenuItem itemText={t('printSticker', 'Imprimir etiqueta')} onClick={printSticker} />
        {canEdit && (
          <OverflowMenuItem
            hasDivider
            isDelete
            itemText={t('removeFromQueue', 'Retirar de la cola')}
            onClick={() => showQueueEntryModal(MODALS.REMOVE_QUEUE_ENTRY, queueEntry)}
          />
        )}
      </OverflowMenu>
    </div>
  );
};
