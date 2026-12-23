import { InlineLoading, OverflowMenuItem, Tag } from '@carbon/react';
import { showModal } from '@openmrs/esm-framework';
import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useProcedureStep } from '../../api';
import { type RequestProcedure, type RequestProcedureStep } from '../../types';
import { procedureSteptDeleteConfirmationDialog, updateProcedureStepStatusDialog } from '../constants';
import { formatDicomDatetime, parseDicomDate } from '../utils/help';
import { useImagingAccess } from '../utils/use-imaging-access';
import { useImagingLabels } from '../utils/use-imaging-labels';
import ImagingReadError from './imaging-read-error.component';
import { RowMenu } from './imaging-row-actions.component';
import { DetailList } from './imaging-table.component';
import styles from './procedure-step-list.scss';

const statusTagTypes: Record<string, React.ComponentProps<typeof Tag>['type']> = {
  completed: 'green',
  'in progress': 'blue',
  rejected: 'red',
};

export interface ProcedureStepListProps {
  requestProcedure: RequestProcedure;
}

/** When, where and with whom a requested exam will be performed. */
const ProcedureStepList: React.FC<ProcedureStepListProps> = ({ requestProcedure }) => {
  const { t } = useTranslation();
  const { canWrite } = useImagingAccess();
  const { modality, stepStatus } = useImagingLabels();
  const { data, error, isLoading, mutate } = useProcedureStep(requestProcedure.id);
  const steps = useMemo(
    () => [...(data ?? [])].sort((a, b) => getScheduledTime(a) - getScheduledTime(b) || a.id - b.id),
    [data],
  );

  const launchStatusDialog = (stepId: number, status: 'completed' | 'rejected') => {
    const dispose = showModal(updateProcedureStepStatusDialog, {
      closeChangeStepStatusModel: () => dispose(),
      mutateSteps: mutate,
      status,
      stepId,
    });
  };

  const launchDeleteDialog = (stepId: number) => {
    const dispose = showModal(procedureSteptDeleteConfirmationDialog, {
      closeDeleteModal: () => dispose(),
      requestId: requestProcedure.id,
      stepId,
    });
  };

  if (error) return <ImagingReadError error={error} headerTitle={t('examSchedule', 'Schedule')} />;
  if (isLoading) return <InlineLoading description={t('loadingProcedureSteps', 'Loading schedule...')} />;
  if (!steps.length) {
    return <p className={styles.notScheduled}>{t('examNotScheduled', 'This exam has not been scheduled yet.')}</p>;
  }

  return (
    <ul aria-label={t('examSchedule', 'Schedule')} className={styles.steps}>
      {steps.map((step) => {
        const status = (step.performedProcedureStepStatus ?? '').trim().toLowerCase();
        const scheduledTime = formatDicomDatetime(step.stepStartDate, step.stepStartTime);

        return (
          <li className={styles.step} key={step.id}>
            <div className={styles.stepHeader}>
              <strong>{scheduledTime}</strong>
              <Tag size="sm" type={statusTagTypes[status] ?? 'gray'}>
                {stepStatus(step.performedProcedureStepStatus)}
              </Tag>
            </div>
            <DetailList
              items={[
                { label: t('exam', 'Exam'), value: step.requestedProcedureDescription },
                { label: t('modality', 'Type of exam'), value: modality(step.modality) },
                {
                  label: t('scheduledPerformingPhysician', 'Responsible professional'),
                  value: step.scheduledPerformingPhysician,
                },
                { label: t('procedureStepLocation', 'Room'), value: step.procedureStepLocation },
                { label: t('device', 'Device'), value: step.stationName || step.aetTitle },
              ]}
            />
            <div className={styles.stepMenu}>
              <RowMenu name={`${modality(step.modality)}, ${scheduledTime}`}>
                {canWrite && status !== 'completed' && status !== 'rejected' && (
                  <OverflowMenuItem
                    className={styles.menuItem}
                    itemText={t('markExamPerformed', 'Mark as performed')}
                    onClick={() => launchStatusDialog(step.id, 'completed')}
                  />
                )}
                {canWrite && status !== 'completed' && status !== 'rejected' && (
                  <OverflowMenuItem
                    className={styles.menuItem}
                    itemText={t('markExamNotPerformed', 'Mark as not performed')}
                    onClick={() => launchStatusDialog(step.id, 'rejected')}
                  />
                )}
                {canWrite && (
                  <OverflowMenuItem
                    className={styles.menuItem}
                    hasDivider
                    isDelete
                    itemText={t('removeStep', 'Delete from schedule')}
                    onClick={() => launchDeleteDialog(step.id)}
                  />
                )}
              </RowMenu>
            </div>
          </li>
        );
      })}
    </ul>
  );
};

function getScheduledTime({ stepStartDate, stepStartTime }: RequestProcedureStep) {
  return parseDicomDate(stepStartDate, stepStartTime)?.getTime() ?? 0;
}

export default ProcedureStepList;
