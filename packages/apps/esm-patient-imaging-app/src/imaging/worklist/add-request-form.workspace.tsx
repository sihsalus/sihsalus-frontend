import {
  Accordion,
  AccordionItem,
  Button,
  ButtonSet,
  Form,
  InlineLoading,
  Select,
  SelectItem,
  TextInput,
} from '@carbon/react';
import { zodResolver } from '@hookform/resolvers/zod';
import { ResponsiveWrapper, showSnackbar, useSession } from '@openmrs/esm-framework';
import { type DefaultPatientWorkspaceProps } from '@openmrs/esm-patient-common-lib';
import React, { useCallback, useEffect, useMemo } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { saveRequestProcedure, useOrthancConfigurations, useRequestsByPatient } from '../../api';
import { type CreateRequestProcedure, requestPriorities } from '../../types';
import ImagingServerNotice from '../components/imaging-server-notice.component';
import ImagingServerSelect from '../components/imaging-server-select.component';
import styles from '../imaging-form.scss';
import { dicomShortTextLength, dicomText, dicomTextLength } from '../utils/dicom-text';
import { generateAccessionNumber, getSignedInName } from '../utils/help';
import { useImagingLabels } from '../utils/use-imaging-labels';
import { useImagingOperation } from '../utils/use-imaging-operation';

/** A draft never carries over to another patient. */
const AddNewRequestWorkspace: React.FC<DefaultPatientWorkspaceProps> = (props) => (
  <AddNewRequestForm key={props.patientUuid} {...props} />
);

const AddNewRequestForm: React.FC<DefaultPatientWorkspaceProps> = ({
  patientUuid,
  closeWorkspace,
  closeWorkspaceWithSavedChanges,
  promptBeforeClosing,
}) => {
  const { t } = useTranslation();
  const session = useSession();
  const { priority: getPriorityLabel } = useImagingLabels();
  const { start, isCurrent, finish, isPending, canWrite } = useImagingOperation(patientUuid);
  const { data: servers, error: serversError, isLoading: isLoadingServers } = useOrthancConfigurations();
  const { mutate } = useRequestsByPatient(patientUuid);

  const requestFormSchema = useMemo(
    () =>
      z.object({
        requestDescription: dicomText(t, dicomTextLength).nonempty(
          t('requestDescriptionMsg', 'Enter the requested exam'),
        ),
        priority: z.string().refine((value) => requestPriorities.includes(value)),
        requestingPhysician: dicomText(t, dicomTextLength).nonempty(
          t('requestingPhysicianMsg', 'Enter who requests the exam'),
        ),
        configurationId: z.string().nonempty(t('selectValidServer', 'Select the imaging server')),
        accessionNumber: dicomText(t, dicomShortTextLength).nonempty(t('accessNumberWarn', 'Enter the request number')),
      }),
    [t],
  );

  type NewRequestFormData = z.infer<typeof requestFormSchema>;

  const defaultValues = useMemo<NewRequestFormData>(
    () => ({
      accessionNumber: generateAccessionNumber(),
      configurationId: '',
      priority: 'routine',
      requestDescription: '',
      requestingPhysician: getSignedInName(session),
    }),
    [session],
  );

  const {
    control,
    handleSubmit,
    resetField,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<NewRequestFormData>({ mode: 'onTouched', resolver: zodResolver(requestFormSchema), defaultValues });

  useEffect(() => {
    if (servers?.length === 1) resetField('configurationId', { defaultValue: String(servers[0].id) });
  }, [servers, resetField]);

  useEffect(() => {
    promptBeforeClosing(() => isDirty);
  }, [isDirty, promptBeforeClosing]);

  const onSubmit = useCallback(
    async (data: NewRequestFormData) => {
      const orthancConfiguration = servers?.find(({ id }) => String(id) === data.configurationId);
      if (!orthancConfiguration) return;

      const abortController = start();
      if (!abortController) return;

      const request: CreateRequestProcedure = {
        orthancConfiguration,
        patientUuid,
        accessionNumber: data.accessionNumber,
        requestingPhysician: data.requestingPhysician,
        requestDescription: data.requestDescription,
        priority: data.priority,
      };

      try {
        await saveRequestProcedure(request, patientUuid, abortController);
        if (!isCurrent(abortController)) return;
        void Promise.resolve()
          .then(() => mutate())
          .catch(() => {
            /* The read hook displays revalidation errors. */
          });
        closeWorkspaceWithSavedChanges();
        showSnackbar({
          kind: 'success',
          title: t('requestSaved', 'Request saved'),
        });
      } catch {
        if (!isCurrent(abortController)) return;
        showSnackbar({
          title: t('errorSavingRequest', 'The request could not be saved'),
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
    [servers, patientUuid, closeWorkspaceWithSavedChanges, t, mutate, start, isCurrent, finish],
  );

  const mustChooseServer = (servers?.length ?? 0) > 1;

  return (
    <Form className={styles.form} id="newRequestForm" onSubmit={handleSubmit(onSubmit)}>
      <div className={styles.container}>
        <ImagingServerNotice isLoading={isLoadingServers} isUnavailable={!!serversError} servers={servers} />
        <div className={styles.fields}>
          <ResponsiveWrapper>
            <Controller
              name="requestDescription"
              control={control}
              render={({ field }) => (
                <TextInput
                  {...field}
                  enableCounter
                  id="requestDescription"
                  invalid={!!errors.requestDescription}
                  invalidText={errors.requestDescription?.message}
                  labelText={t('requestDescription', 'Requested exam')}
                  maxCount={dicomTextLength}
                />
              )}
            />
          </ResponsiveWrapper>
          <ResponsiveWrapper>
            <Controller
              name="priority"
              control={control}
              render={({ field }) => (
                <Select {...field} id="priority" labelText={t('priority', 'Priority')}>
                  {requestPriorities.map((value) => (
                    <SelectItem key={value} text={getPriorityLabel(value)} value={value} />
                  ))}
                </Select>
              )}
            />
          </ResponsiveWrapper>
          <ResponsiveWrapper>
            <Controller
              name="requestingPhysician"
              control={control}
              render={({ field }) => (
                <TextInput
                  {...field}
                  id="requestingPhysician"
                  invalid={!!errors.requestingPhysician}
                  invalidText={errors.requestingPhysician?.message}
                  labelText={t('requestingPhysician', 'Requested by')}
                  maxLength={dicomTextLength}
                />
              )}
            />
          </ResponsiveWrapper>
        </div>
        <Accordion>
          <AccordionItem
            open={mustChooseServer || !!errors.configurationId || !!errors.accessionNumber}
            title={t('technicalDetails', 'Technical details')}
          >
            <div className={styles.fields}>
              <ResponsiveWrapper>
                <Controller
                  name="configurationId"
                  control={control}
                  render={({ field }) => (
                    <ImagingServerSelect
                      {...field}
                      invalid={!!errors.configurationId}
                      invalidText={errors.configurationId?.message}
                      servers={servers}
                    />
                  )}
                />
              </ResponsiveWrapper>
              <ResponsiveWrapper>
                <Controller
                  name="accessionNumber"
                  control={control}
                  render={({ field }) => (
                    <div className={styles.accessionRow}>
                      <TextInput
                        {...field}
                        id="accessionNumber"
                        invalid={!!errors.accessionNumber}
                        invalidText={errors.accessionNumber?.message}
                        labelText={t('accessionNumber', 'Request number')}
                        maxLength={dicomShortTextLength}
                      />
                      <Button
                        className={styles.generateButton}
                        kind="tertiary"
                        size="md"
                        onClick={() => field.onChange(generateAccessionNumber())}
                      >
                        {t('generateNumber', 'Generate number')}
                      </Button>
                    </div>
                  )}
                />
              </ResponsiveWrapper>
            </div>
          </AccordionItem>
        </Accordion>
      </div>
      <ButtonSet className={styles.buttonSet}>
        <Button className={styles.button} onClick={() => closeWorkspace()} disabled={isPending} kind="secondary">
          {t('discard', 'Discard')}
        </Button>
        <Button
          className={styles.button}
          kind="primary"
          disabled={isSubmitting || isPending || !canWrite || !servers?.length}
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

export default AddNewRequestWorkspace;
