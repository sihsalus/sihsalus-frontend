/**
 * What can be done with a patient of the queue. The button is the next step:
 *
 * - Waiting for triage -> "Iniciar triaje"
 * - In triage, without vital signs -> "Registrar triaje"
 * - With vital signs and no priority yet -> "Asignar prioridad", which sends the patient to the attention
 * - Waiting for the attention -> "Atender"
 * - In attention -> "Registrar atención" and, once the first note is written, "Evolución o salida"
 *
 * The menu has the rest.
 */

import { Button, OverflowMenu, OverflowMenuItem } from '@carbon/react';
import {
  getUserFacingErrorMessage,
  isDesktop,
  launchWorkspace2,
  navigate,
  showSnackbar,
  useConfig,
  useLayoutType,
  userHasAccess,
  useSession,
} from '@openmrs/esm-framework';
import React, { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { type Config } from '../../../config-schema';
import {
  emergencyEditPrivilege,
  emergencyPrivilege,
  MODALS,
  patientIdentityPrintPrivilege,
  WORKSPACES,
} from '../../../constants';
import { useTriageForm } from '../../../emergency-workflow/hooks/useTriageForm';
import { updateEmergencyQueueEntry, useMutateEmergencyQueueEntries } from '../../../resources/emergency.resource';
import { showIdentityPrintModal, showQueueEntryModal, showRemovalModal } from '../../../utils/queue-entry-modal';
import { getStage, isBeforeAttention } from '../../../utils/stage';
import { hasAttentionRecord, hasTriageRecord } from '../../../utils/visit-records';
import styles from './emergency-queue-actions-cell.scss';
import { type EmergencyQueueTableCellProps } from './emergency-queue-name-cell.component';

export const EmergencyQueueActionsCell: React.FC<EmergencyQueueTableCellProps> = ({ queueEntry }) => {
  const { t } = useTranslation();
  const size = isDesktop(useLayoutType()) ? 'sm' : 'lg';
  const config = useConfig<Config>();
  const user = useSession()?.user;
  const canEdit = userHasAccess(emergencyEditPrivilege, user);
  const canPrintLabel = userHasAccess([emergencyPrivilege, patientIdentityPrintPrivilege, 'Get Patients'], user);
  const { mutateEmergencyQueueEntries } = useMutateEmergencyQueueEntries();
  const openTriageForm = useTriageForm(queueEntry);

  const stage = getStage(queueEntry, config);
  const needsTriage = isBeforeAttention(queueEntry, config);
  const hasTriage = hasTriageRecord(queueEntry, config);
  const patientName = queueEntry.patient.person?.display || queueEntry.patient.display;
  const menuLabelId = useId();
  const menuLabel = t('moreActionsFor', 'Más acciones para {{name}}', {
    name: patientName,
    interpolation: { escapeValue: false },
  });

  const openAttentionForm = () => void launchWorkspace2(WORKSPACES.ATTENTION_FORM, { queueEntry });
  const openPriorityModal = () => showQueueEntryModal(MODALS.ASSIGN_PRIORITY, queueEntry);

  const openServeModal = () => showQueueEntryModal(MODALS.SERVE_PATIENT, queueEntry);

  const getNextStep = (): { label: string; onClick: () => void } => {
    if (needsTriage && hasTriage) {
      return { label: t('assignPriority', 'Asignar prioridad'), onClick: openPriorityModal };
    }
    switch (stage) {
      case 'waitingTriage':
        return { label: t('startTriage', 'Iniciar triaje'), onClick: openServeModal };
      case 'inTriage':
        return { label: t('recordTriage', 'Registrar triaje'), onClick: openTriageForm };
      case 'waitingAttention':
        return { label: t('serve', 'Atender'), onClick: openServeModal };
      case 'inAttention':
        return {
          label: hasAttentionRecord(queueEntry, config)
            ? t('recordEvolution', 'Evolución o salida')
            : t('recordAttention', 'Registrar atención'),
          onClick: openAttentionForm,
        };
    }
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
        {canEdit && needsTriage && !hasTriage && (
          <OverflowMenuItem itemText={t('assignPriority', 'Asignar prioridad')} onClick={openPriorityModal} />
        )}
        {canEdit && needsTriage && hasTriage && (
          <OverflowMenuItem itemText={t('recordVitalSigns', 'Registrar signos vitales')} onClick={openTriageForm} />
        )}
        {canEdit && !needsTriage && !hasTriage && (
          <OverflowMenuItem itemText={t('completeTriage', 'Completar triaje')} onClick={openTriageForm} />
        )}
        {canEdit && !needsTriage && (
          <OverflowMenuItem itemText={t('changePriority', 'Cambiar prioridad')} onClick={openPriorityModal} />
        )}
        {canEdit && (stage === 'inTriage' || stage === 'inAttention') && (
          <OverflowMenuItem itemText={t('returnToWaiting', 'Devolver a espera')} onClick={returnToWaiting} />
        )}
        <OverflowMenuItem
          itemText={t('viewChart', 'Ver historia clínica')}
          onClick={() =>
            navigate({ to: `${globalThis.spaBase}/patient/${queueEntry.patient.uuid}/chart/Patient%20Summary` })
          }
        />
        {canPrintLabel && (
          <OverflowMenuItem
            itemText={t('printSticker', 'Imprimir etiqueta')}
            onClick={() => showIdentityPrintModal(queueEntry.patient.uuid)}
          />
        )}
        {canEdit && (
          <OverflowMenuItem
            hasDivider
            isDelete
            itemText={t('removeFromQueue', 'Retirar de la cola')}
            onClick={() => showRemovalModal([queueEntry])}
          />
        )}
      </OverflowMenu>
    </div>
  );
};
