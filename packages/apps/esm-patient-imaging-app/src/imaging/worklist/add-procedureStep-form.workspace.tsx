import { Button, ButtonSet, Form, InlineLoading, Select, SelectItem, TextInput } from '@carbon/react';
import { zodResolver } from '@hookform/resolvers/zod';
import { OpenmrsDatePicker, ResponsiveWrapper, showSnackbar, useSession } from '@openmrs/esm-framework';
import { type DefaultPatientWorkspaceProps } from '@openmrs/esm-patient-common-lib';
import React, { useCallback, useEffect, useMemo } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { saveRequestProcedureStep, useProcedureStep, useRequestsByPatient } from '../../api';
import { acquisitionModalities, type CreateRequestProcedureStep, type RequestProcedure } from '../../types';
import { DetailList } from '../components/imaging-table.component';
import styles from '../imaging-form.scss';
import { dicomShortTextLength, dicomText, dicomTextLength } from '../utils/dicom-text';
import { getRequestedExam, getSignedInName, toDicomDate, toDicomTime } from '../utils/help';
import { useImagingLabels } from '../utils/use-imaging-labels';
import { useImagingOperation } from '../utils/use-imaging-operation';

export interface AddNewProcedureStepWorkspaceProps extends DefaultPatientWorkspaceProps {
  request: RequestProcedure;
}

/** A draft never carries over to another patient or request. */
const AddNewProcedureStepWorkspace: React.FC<AddNewProcedureStepWorkspaceProps> = (props) => (
  <AddNewProcedureStepForm key={`${props.patientUuid}:${props.request.id}`} {...props} />
);

const AddNewProcedureStepForm: React.FC<AddNewProcedureStepWorkspaceProps> = ({
  patientUuid,
  request,
  closeWorkspace,
  closeWorkspaceWithSavedChanges,
  promptBeforeClosing,
}) => {
  const { t } = useTranslation();
  const session = useSession();
  const labels = useImagingLabels();
  const { start, isCurrent, finish, isPending, canWrite } = useImagingOperation(`${patientUuid}:${request.id}`);
  const { mutate } = useProcedureStep(request.id);
  const { mutate: requestMutate } = useRequestsByPatient(patientUuid);

  const procedureStepFormSchema = useMemo(
    () =>
      z.object({
        requestedProcedureDescription: dicomText(t, dicomTextLength).nonempty(
          t('requestDescriptionMsg', 'Enter the requested exam'),
        ),
        modality: z.string().refine((value) => acquisitionModalities.includes(value), {
          message: t('modalityRequiredWarn', 'Choose the type of exam'),
        }),
        stepStartDate: z.date({ error: () => t('stepDateWarn', 'Enter the date') }),
        stepStartTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, t('validStepTime', 'Enter the time')),
        scheduledPerformingPhysician: dicomText(t, dicomTextLength).nonempty(
          t('scheduledPerformingPhysicianWarn', 'Enter who is responsible for the exam'),
        ),
        aetTitle: dicomText(t, dicomShortTextLength)
          .nonempty(t('aetTitleWarn', 'Enter the device code'))
          .regex(/^[\x20-\x7e]*$/, t('aetTitleCharacters', 'Use only letters without accents, numbers and symbols')),
        procedureStepLocation: dicomText(t, dicomShortTextLength),
        stationName: dicomText(t, dicomShortTextLength),
      }),
    [t],
  );

  type NewProcedureStepFormData = z.infer<typeof procedureStepFormSchema>;

  const defaultValues = useMemo<NewProcedureStepFormData>(
    () => ({
      aetTitle: '',
      modality: '',
      procedureStepLocation: '',
      requestedProcedureDescription: getRequestedExam(request),
      scheduledPerformingPhysician: getSignedInName(session),
      stationName: '',
      stepStartDate: new Date(),
      stepStartTime: '',
    }),
    [request, session],
  );

  const {
    control,
    handleSubmit,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<NewProcedureStepFormData>({
    mode: 'onTouched',
    resolver: zodResolver(procedureStepFormSchema),
    defaultValues,
  });

  useEffect(() => {
    promptBeforeClosing(() => isDirty);
  }, [isDirty, promptBeforeClosing]);

  const onSubmit = useCallback(
    async (data: NewProcedureStepFormData) => {
      if (request.mrsPatientUuid !== patientUuid) {
        showSnackbar({
          kind: 'error',
          title: t('imagingContextChanged', 'Reopen imaging for the current patient before saving.'),
        });
        return;
      }

      const step: CreateRequestProcedureStep = {
        requestId: request.id,
        modality: data.modality,
        aetTitle: data.aetTitle,
        scheduledPerformingPhysician: data.scheduledPerformingPhysician,
        requestedProcedureDescription: data.requestedProcedureDescription,
        stepStartDate: toDicomDate(data.stepStartDate),
        stepStartTime: toDicomTime(data.stepStartTime),
        stationName: data.stationName || null,
        procedureStepLocation: data.procedureStepLocation || null,
      };

      const abortController = start();
      if (!abortController) return;
      try {
        await saveRequestProcedureStep(step, request.id, abortController);
        if (!isCurrent(abortController)) return;
        void Promise.allSettled([mutate(), requestMutate()]);
        closeWorkspaceWithSavedChanges();
        showSnackbar({
          kind: 'success',
          title: t('procedureStepSaved', 'Exam scheduled'),
        });
      } catch {
        if (!isCurrent(abortController)) return;
        showSnackbar({
          title: t('errorSavingProcedureStep', 'The exam could not be scheduled'),
          kind: 'error',
          subtitle: t(
            'imagingOperationFailed',
            'The operation could not be completed. Refresh and check the result before trying again.',
          ),
          isLowContrast: false,
        });
      } finally {
        finish(abortController);
      }
    },
    [request, patientUuid, closeWorkspaceWithSavedChanges, t, mutate, requestMutate, start, isCurrent, finish],
  );

  return (
    <Form className={styles.form} onSubmit={handleSubmit(onSubmit)} id="newRequestStepForm">
      <div className={styles.container}>
        <DetailList
          items={[
            { label: t('requestingPhysician', 'Requested by'), value: request.requestingPhysician },
            { label: t('priority', 'Priority'), value: labels.priority(request.priority) },
            { label: t('accessionNumber', 'Request number'), value: request.accessionNumber },
          ]}
        />
        <div className={styles.fields}>
          <ResponsiveWrapper>
            <Controller
              name="requestedProcedureDescription"
              control={control}
              render={({ field }) => (
                <TextInput
                  {...field}
                  enableCounter
                  id="requestedProcedureDescription"
                  invalid={!!errors.requestedProcedureDescription}
                  invalidText={errors.requestedProcedureDescription?.message}
                  labelText={t('requestDescription', 'Requested exam')}
                  maxCount={dicomTextLength}
                />
              )}
            />
          </ResponsiveWrapper>
          <ResponsiveWrapper>
            <Controller
              name="modality"
              control={control}
              render={({ field }) => (
                <Select
                  {...field}
                  id="modality"
                  invalid={!!errors.modality}
                  invalidText={errors.modality?.message}
                  labelText={t('modality', 'Type of exam')}
                >
                  <SelectItem text={t('chooseAnOption', 'Choose an option')} value="" />
                  {acquisitionModalities.map((code) => (
                    <SelectItem key={code} text={`${labels.modality(code)} (${code})`} value={code} />
                  ))}
                </Select>
              )}
            />
          </ResponsiveWrapper>
          <div className={styles.fieldPair}>
            <ResponsiveWrapper>
              <Controller
                name="stepStartDate"
                control={control}
                render={({ field }) => (
                  <OpenmrsDatePicker
                    {...field}
                    data-testid="stepStartDate"
                    id="stepStartDate"
                    invalid={!!errors.stepStartDate}
                    invalidText={errors.stepStartDate?.message}
                    labelText={t('stepStartDate', 'Date')}
                  />
                )}
              />
            </ResponsiveWrapper>
            <ResponsiveWrapper>
              <Controller
                name="stepStartTime"
                control={control}
                render={({ field }) => (
                  <TextInput
                    {...field}
                    id="stepStartTime"
                    invalid={!!errors.stepStartTime}
                    invalidText={errors.stepStartTime?.message}
                    labelText={t('startTime', 'Time')}
                    type="time"
                  />
                )}
              />
            </ResponsiveWrapper>
          </div>
          <ResponsiveWrapper>
            <Controller
              name="scheduledPerformingPhysician"
              control={control}
              render={({ field }) => (
                <TextInput
                  {...field}
                  id="scheduledPerformingPhysician"
                  invalid={!!errors.scheduledPerformingPhysician}
                  invalidText={errors.scheduledPerformingPhysician?.message}
                  labelText={t('scheduledPerformingPhysician', 'Responsible professional')}
                  maxLength={dicomTextLength}
                />
              )}
            />
          </ResponsiveWrapper>
          <ResponsiveWrapper>
            <Controller
              name="aetTitle"
              control={control}
              render={({ field }) => (
                <TextInput
                  {...field}
                  helperText={t('aetTitleHelp', 'Identifies the device in the imaging network. Support has it.')}
                  id="aetTitle"
                  invalid={!!errors.aetTitle}
                  invalidText={errors.aetTitle?.message}
                  labelText={t('aetTitle', 'Device code (AE Title)')}
                  maxLength={dicomShortTextLength}
                />
              )}
            />
          </ResponsiveWrapper>
          <div className={styles.fieldPair}>
            <ResponsiveWrapper>
              <Controller
                name="procedureStepLocation"
                control={control}
                render={({ field }) => (
                  <TextInput
                    {...field}
                    id="procedureStepLocation"
                    invalid={!!errors.procedureStepLocation}
                    invalidText={errors.procedureStepLocation?.message}
                    labelText={t('procedureStepLocationOptional', 'Room (optional)')}
                    maxLength={dicomShortTextLength}
                  />
                )}
              />
            </ResponsiveWrapper>
            <ResponsiveWrapper>
              <Controller
                name="stationName"
                control={control}
                render={({ field }) => (
                  <TextInput
                    {...field}
                    id="stationName"
                    invalid={!!errors.stationName}
                    invalidText={errors.stationName?.message}
                    labelText={t('stationNameOptional', 'Device name (optional)')}
                    maxLength={dicomShortTextLength}
                  />
                )}
              />
            </ResponsiveWrapper>
          </div>
        </div>
      </div>
      <ButtonSet className={styles.buttonSet}>
        <Button className={styles.button} kind="secondary" disabled={isPending} onClick={() => closeWorkspace()}>
          {t('discard', 'Discard')}
        </Button>
        <Button
          className={styles.button}
          kind="primary"
          disabled={isSubmitting || isPending || !canWrite}
          type="submit"
        >
          {isSubmitting ? (
            <InlineLoading description={t('saving', 'Saving') + '...'} />
          ) : (
            t('saveAndClose', 'Save and Close')
          )}
        </Button>
      </ButtonSet>
    </Form>
  );
};

export default AddNewProcedureStepWorkspace;
