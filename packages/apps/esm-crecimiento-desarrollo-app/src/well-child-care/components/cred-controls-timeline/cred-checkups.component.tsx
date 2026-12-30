import { Button, InlineNotification } from '@carbon/react';
import { Add, Calendar } from '@carbon/react/icons';
import { showSnackbar, useConfig, userHasAccess, useSession } from '@openmrs/esm-framework';
import { useLaunchWorkspaceRequiringVisit } from '@openmrs/esm-patient-common-lib';
import dayjs from 'dayjs';
import React, { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ConfigObject } from '../../../config-schema';
import { growthDevelopmentWritePrivileges } from '../../../constants';
import { useCREDSchedule } from '../../../hooks/useCREDSchedule';
import { useMutateAppointments } from '../../../ui/form/appointments-form.resource';
import { SummaryCard, type SummaryCardRow } from '../../../ui/summary-card.component';
import { getCREDControlsToSchedule } from '../../../utils/cred-control-intervals';
import { translateCredControlLabel } from '../../../utils/cred-label-translations';
import { createCREDAppointments } from '../../common/cred-appointments.resource';
import { CredControlStatus } from './cred-control-status.component';

interface CredCheckupsProps {
  patientUuid: string;
}

const CredCheckups: React.FC<CredCheckupsProps> = ({ patientUuid }) => {
  const { t } = useTranslation('@sihsalus/esm-cred-app');
  const config = useConfig<ConfigObject>();
  const session = useSession();
  const canEdit = userHasAccess(growthDevelopmentWritePrivileges, session?.user);
  const {
    controls,
    nextDueControl,
    completedCount,
    totalCount,
    isLoading,
    error,
    missingNeonatalDischarge,
    neonatalValidationMessage,
  } = useCREDSchedule(patientUuid);
  const launchControlWorkspace = useLaunchWorkspaceRequiringVisit<{
    workspaceTitle: string;
    patientUuid: string;
    control: typeof nextDueControl;
    type: 'newControl';
  }>(patientUuid, 'wellchild-control-form');
  const { mutateAppointments } = useMutateAppointments();

  const [isGenerating, setIsGenerating] = useState(false);

  const controlsToSchedule = useMemo(() => getCREDControlsToSchedule(nextDueControl), [nextDueControl]);

  const otherAppointments = useMemo(
    () =>
      controls.filter(
        ({ status, appointmentUuid }) => status === 'scheduled' && appointmentUuid !== nextDueControl?.appointmentUuid,
      ),
    [controls, nextDueControl?.appointmentUuid],
  );
  const canRegisterNextControl = Boolean(
    nextDueControl &&
      (nextDueControl.controlNumber === 1 || !dayjs().isBefore(dayjs(nextDueControl.targetDate), 'day')),
  );

  const handleRegisterControl = useCallback(() => {
    launchControlWorkspace({
      workspaceTitle: t('newCredEncounter', 'Nuevo Control Crecimiento y Desarrollo'),
      patientUuid,
      control: nextDueControl,
      type: 'newControl',
    });
  }, [launchControlWorkspace, nextDueControl, patientUuid, t]);

  const handleGenerateAppointments = useCallback(async () => {
    const serviceUuid = config.credScheduling?.appointmentServiceUuid;
    if (!serviceUuid) {
      showSnackbar({
        title: t('configError', 'Error de configuración'),
        subtitle: t(
          'noAppointmentServiceUuid',
          'No se ha configurado el UUID del servicio de citas Crecimiento y Desarrollo.',
        ),
        kind: 'error',
      });
      return;
    }

    const locationUuid = config.credScheduling?.appointmentLocationUuid;
    if (!locationUuid) {
      showSnackbar({
        title: t('locationError', 'Error de UPSS'),
        subtitle: t('noAppointmentLocationUuid', 'No se configuró la UPSS asistencial para las citas CRED.'),
        kind: 'error',
      });
      return;
    }

    setIsGenerating(true);
    try {
      const result = await createCREDAppointments(
        patientUuid,
        controlsToSchedule,
        serviceUuid,
        locationUuid,
        config.credScheduling?.defaultAppointmentDurationMins ?? 30,
      );

      if (result.created.length > 0) {
        showSnackbar({
          title: t('appointmentsCreated', 'Cita creada'),
          subtitle: t('appointmentsCreatedDetail', 'La cita Crecimiento y Desarrollo se creó correctamente.', {
            count: result.created.length,
          }),
          kind: 'success',
        });
        mutateAppointments();
      }

      if (result.errors.length > 0) {
        showSnackbar({
          title: t('someAppointmentsFailed', 'No se pudo crear la cita'),
          subtitle: t('appointmentsFailedDetail', 'La cita Crecimiento y Desarrollo no pudo crearse.', {
            count: result.errors.length,
          }),
          kind: 'warning',
        });
      }
    } catch (err) {
      showSnackbar({
        title: t('appointmentError', 'Error al crear citas'),
        subtitle: (err as Error).message,
        kind: 'error',
      });
    } finally {
      setIsGenerating(false);
    }
  }, [config, controlsToSchedule, patientUuid, mutateAppointments, t]);

  const rows: SummaryCardRow[] = [
    {
      id: 'progress',
      label: t('controlsProgress', 'Avance'),
      value: t('completedOf', '{{completed}} de {{total}} realizados', {
        completed: completedCount,
        total: totalCount,
      }),
    },
  ];
  if (nextDueControl) {
    rows.unshift(
      {
        id: 'next',
        label: t('nextDueControl', 'Próximo control'),
        value: t('credRecordedControlNumber', 'Control {{number}}', { number: nextDueControl.controlNumber }),
      },
      {
        id: 'date',
        label:
          nextDueControl.controlNumber === 1
            ? t('recommendedControlDate', 'Fecha recomendada')
            : t('minimumControlDate', 'Fecha mínima'),
        value: dayjs(nextDueControl.targetDate).format('DD/MM/YYYY'),
      },
      ...(nextDueControl.appointmentDate
        ? [
            {
              id: 'appointment',
              label: t('appointmentDate', 'Fecha de cita'),
              value: dayjs(nextDueControl.appointmentDate).format('DD/MM/YYYY'),
            },
          ]
        : []),
    );
  }
  rows.push(
    ...otherAppointments.map(({ controlNumber, label, appointmentDate }) => ({
      id: `appointment-${controlNumber}`,
      label: t('appointmentForAge', 'Cita del control: {{age}}', { age: translateCredControlLabel(t, label) }),
      value: dayjs(appointmentDate).format('DD/MM/YYYY'),
    })),
  );

  // Only the step that can be taken today is offered; a disabled button would not say why.
  const action = !canEdit ? null : canRegisterNextControl ? (
    <Button kind="ghost" size="sm" renderIcon={Add} onClick={handleRegisterControl}>
      {t('registerControl', 'Registrar control')}
    </Button>
  ) : controlsToSchedule.length > 0 ? (
    <Button kind="ghost" size="sm" renderIcon={Calendar} onClick={handleGenerateAppointments} disabled={isGenerating}>
      {isGenerating ? t('generatingAppointments', 'Generando citas...') : t('generateAppointments', 'Generar cita')}
    </Button>
  ) : null;

  return (
    <SummaryCard
      title={t('credCheckups', 'Controles de crecimiento y desarrollo')}
      isLoading={isLoading}
      error={error}
      status={nextDueControl && <CredControlStatus status={nextDueControl.status} />}
      action={action}
      notice={
        missingNeonatalDischarge && (
          <InlineNotification
            kind="warning"
            lowContrast
            hideCloseButton
            title={t(neonatalValidationMessage ?? 'neonatalDischargeRequired')}
          />
        )
      }
      rows={rows}
    />
  );
};

export default CredCheckups;
