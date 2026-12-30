import { Button, InlineNotification } from '@carbon/react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Workspace2 } from '@openmrs/esm-framework';
import type { PatientWorkspace2DefinitionProps } from '@openmrs/esm-patient-common-lib';
import React, { useCallback, useMemo } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import type { Procedure } from '../../types';
import ProceduresForm from './procedures.form.component';

export type ProceduresFormProps = {
  procedure?: Procedure;
  formContext: 'creating' | 'editing';
};

const createSchema = (t: (key: string, fallback: string) => string) =>
  z
    .object({
      procedureCoded: z.string().min(1, t('procedureRequired', 'A procedure is required')),
      procedureType: z.string().min(1, t('procedureTypeRequired', 'Procedure type is required')),
      bodySite: z.string().min(1, t('bodySiteRequired', 'Body site is required')),
      startDateTime: z.date().optional().nullable(),
      endDateTime: z.date().optional().nullable(),
      status: z.string().min(1, t('statusRequired', 'Status is required')),
      notes: z.string().optional(),
      estimatedStartDate: z.string().optional(),
      duration: z
        .number()
        .int()
        .positive(t('durationPositive', 'Duration must be a positive number'))
        .nullable()
        .optional(),
      durationUnit: z.string().optional().nullable(),
    })
    .refine((data) => Boolean(data.startDateTime) || Boolean(data.estimatedStartDate), {
      message: t('startDateRequired', 'Start date is required'),
      path: ['startDateTime'],
    })
    .refine(
      (data) => {
        if (!data.endDateTime) return true;
        if (data.startDateTime) {
          return data.endDateTime >= data.startDateTime;
        }
        if (data.estimatedStartDate) {
          const [year, month] = data.estimatedStartDate.split('-').map(Number);
          const start = new Date(year, Number.isFinite(month) ? month - 1 : 0, 1);
          return data.endDateTime >= start;
        }
        return true;
      },
      { message: t('endDateAfterStart', 'End date must be on or after start date'), path: ['endDateTime'] },
    )
    .refine(
      (data) => {
        const hasDuration = data.duration != null;
        return !hasDuration || Boolean(data.durationUnit);
      },
      {
        message: t('durationUnitRequired', 'Duration unit is required when a duration is provided'),
        path: ['durationUnit'],
      },
    );

export type ProceduresFormSchema = z.infer<ReturnType<typeof createSchema>>;

const ProceduresFormWorkspace: React.FC<PatientWorkspace2DefinitionProps<ProceduresFormProps, object>> = ({
  closeWorkspace,
  groupProps: { patientUuid },
  workspaceProps: { procedure, formContext },
}) => {
  const { t } = useTranslation();
  const schema = useMemo(() => createSchema(t), [t]);

  const methods = useForm<ProceduresFormSchema>({
    mode: 'all',
    resolver: zodResolver(schema),
    defaultValues: {
      procedureCoded: procedure?.procedureCoded?.uuid ?? '',
      procedureType: procedure?.procedureType?.uuid ?? '',
      bodySite: procedure?.bodySite?.uuid ?? '',
      // For an estimated date the server fills startDateTime with the first day of that year or month.
      // Nobody recorded that day, so the form must not offer it as an exact date.
      startDateTime:
        procedure?.startDateTime && !procedure.estimatedStartDate ? new Date(procedure.startDateTime) : null,
      endDateTime: procedure?.endDateTime ? new Date(procedure.endDateTime) : null,
      status: procedure?.status?.uuid ?? '',
      notes: procedure?.notes ?? '',
      estimatedStartDate: procedure?.estimatedStartDate ?? '',
      duration: typeof procedure?.duration === 'number' ? procedure.duration : null,
      durationUnit: procedure?.durationUnit?.uuid ?? '',
    },
  });

  const closeWorkspaceAfterSaveHandler = useCallback(() => {
    closeWorkspace({ discardUnsavedChanges: true });
  }, [closeWorkspace]);

  const closeWorkspaceHandler = useCallback(() => {
    closeWorkspace();
  }, [closeWorkspace]);

  return (
    <Workspace2
      title={
        formContext === 'editing' ? t('editProcedure', 'Edit procedure') : t('recordProcedure', 'Record procedure')
      }
      hasUnsavedChanges={methods.formState.isDirty}
    >
      {!patientUuid ||
      (formContext === 'editing' ? !procedure?.uuid || procedure.patient?.uuid !== patientUuid : Boolean(procedure)) ? (
        <>
          <InlineNotification
            kind="error"
            lowContrast
            hideCloseButton
            title={t(
              'procedureContextMismatch',
              'This procedure does not match the open patient chart. Close it and reopen it from the correct chart.',
            )}
          />
          <Button kind="secondary" onClick={closeWorkspaceHandler}>
            {t('cancel', 'Cancel')}
          </Button>
        </>
      ) : (
        <FormProvider {...methods}>
          <ProceduresForm
            closeWorkspace={closeWorkspaceHandler}
            closeWorkspaceAfterSave={closeWorkspaceAfterSaveHandler}
            patientUuid={patientUuid}
            procedure={procedure}
          />
        </FormProvider>
      )}
    </Workspace2>
  );
};

export default ProceduresFormWorkspace;
