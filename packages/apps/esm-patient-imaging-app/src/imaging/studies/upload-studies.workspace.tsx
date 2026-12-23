import {
  Button,
  ButtonSet,
  FileUploaderButton,
  FileUploaderItem,
  Form,
  InlineLoading,
  InlineNotification,
  Row,
} from '@carbon/react';
import { zodResolver } from '@hookform/resolvers/zod';
import { ExtensionSlot, ResponsiveWrapper, showSnackbar, useLayoutType } from '@openmrs/esm-framework';
import { type DefaultPatientWorkspaceProps } from '@openmrs/esm-patient-common-lib';
import React, { type ChangeEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { StudyUploadError, uploadStudies, useOrthancConfigurations, useStudiesByPatient } from '../../api';
import ImagingServerNotice from '../components/imaging-server-notice.component';
import ImagingServerSelect from '../components/imaging-server-select.component';
import { maxUploadImageDataSize } from '../constants';
import styles from '../imaging-form.scss';
import { useImagingOperation } from '../utils/use-imaging-operation';

const UploadStudiesWorkspace: React.FC<DefaultPatientWorkspaceProps> = ({ patientUuid, closeWorkspace, setTitle }) => {
  const { t } = useTranslation();
  const isTablet = useLayoutType() === 'tablet';
  useEffect(() => setTitle?.(t('uploadDicom', 'Upload images')), [setTitle, t]);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const mounted = useRef(true);
  const patientScope = useRef({ patientUuid });
  if (patientScope.current.patientUuid !== patientUuid) patientScope.current = { patientUuid };
  // Access can change mid-upload; reconcile this queue before allowing another batch.
  const pendingUpload = useRef<AbortController | null>(null);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const [uploadIssue, setUploadIssue] = useState<string | null>(null);
  const { start, isCurrent, finish, isPending, canWrite } = useImagingOperation(patientUuid);
  // biome-ignore lint/correctness/useExhaustiveDependencies: Queued files and recovery messages belong to the patient that selected them.
  useEffect(() => {
    setSelectedFiles([]);
    setUploadIssue(null);
  }, [patientUuid]);
  const { data: servers, error: serversError, isLoading: isLoadingServers } = useOrthancConfigurations();
  const { mutate } = useStudiesByPatient(patientUuid);
  const patientState = useMemo(() => ({ patientUuid }), [patientUuid]);

  const uploadStudiesFormSchema = useMemo(
    () => z.object({ configurationId: z.string().nonempty(t('selectValidServer', 'Select the imaging server')) }),
    [t],
  );

  type UploadStudiesFormData = z.infer<typeof uploadStudiesFormSchema>;

  const {
    control,
    handleSubmit,
    reset,
    resetField,
    formState: { errors, isSubmitting },
  } = useForm<UploadStudiesFormData>({
    mode: 'all',
    resolver: zodResolver(uploadStudiesFormSchema),
    defaultValues: { configurationId: '' },
  });

  // biome-ignore lint/correctness/useExhaustiveDependencies: Changing patients must discard the previous patient's server selection.
  useEffect(() => {
    reset();
  }, [patientUuid, reset]);

  useEffect(() => {
    if (servers?.length === 1) resetField('configurationId', { defaultValue: String(servers[0].id) });
  }, [servers, resetField]);

  const onSubmit = useCallback(
    async ({ configurationId }: UploadStudiesFormData) => {
      const configuration = servers?.find(({ id }) => String(id) === configurationId);
      if (!configuration) return;

      if (selectedFiles.length === 0) {
        showSnackbar({
          title: t('uploadStudiesError', 'The images could not be uploaded'),
          subtitle: t('selectFilesUploadError', 'Select files to upload'),
          kind: 'error',
          isLowContrast: false,
        });
        return;
      }

      const oversized = selectedFiles.some((file) => file.size > maxUploadImageDataSize);
      if (oversized) {
        showSnackbar({
          title: t('uploadStudiesError', 'The images could not be uploaded'),
          subtitle:
            t('uploadErrorMsg', 'One or more files exceed the size limit of ') +
            `${maxUploadImageDataSize / 1000000} MB.`,
          kind: 'error',
          isLowContrast: false,
        });
        return;
      }

      if (selectedFiles.some((file) => !/\.dcm$/i.test(file.name) || file.size === 0)) {
        setUploadIssue(
          t('dicomOnly', 'Select non-empty .dcm files. ZIP upload is unavailable with this imaging server.'),
        );
        return;
      }
      if (pendingUpload.current) return;
      const abortController = start();
      if (!abortController) return;
      pendingUpload.current = abortController;
      const submittedScope = patientScope.current;
      const canReconcileQueue = () =>
        mounted.current && patientScope.current === submittedScope && pendingUpload.current === abortController;
      setUploadIssue(null);
      try {
        await uploadStudies(selectedFiles, configuration, patientUuid, abortController);
        if (!canReconcileQueue()) return;
        setSelectedFiles([]);
        if (!isCurrent(abortController)) {
          setUploadIssue(
            t(
              'uploadSavedRefreshFailed',
              'The files were uploaded, but the study list could not be refreshed. Reopen the imaging tab to check them.',
            ),
          );
          return;
        }
        try {
          await mutate();
        } catch {
          if (isCurrent(abortController)) {
            setUploadIssue(
              t(
                'uploadSavedRefreshFailed',
                'The files were uploaded, but the study list could not be refreshed. Reopen the imaging tab to check them.',
              ),
            );
          }
          return;
        }
        if (isCurrent(abortController)) closeWorkspace();
      } catch (error) {
        if (!canReconcileQueue()) return;
        if (!(error instanceof StudyUploadError)) {
          // API preflight errors occur before any file is sent; preserve that queue.
          setUploadIssue(
            t(
              'imagingOperationFailed',
              'The operation could not be completed. Refresh and check the result before trying again.',
            ),
          );
          if (isCurrent(abortController))
            showSnackbar({
              title: t('uploadStudiesError', 'The images could not be uploaded'),
              kind: 'error',
              isLowContrast: false,
              subtitle: t(
                'imagingOperationFailed',
                'The operation could not be completed. Refresh and check the result before trying again.',
              ),
            });
          return;
        }
        const completed = error.completedFiles.length;
        const failedIndex = error.failedIndex;
        // Keep only files that have not been sent. The uncertain file requires review.
        setSelectedFiles(selectedFiles.slice(failedIndex + (error.hasUncertainFile ? 1 : 0)));
        setUploadIssue(
          error.hasUncertainFile
            ? t(
                'uploadInterrupted',
                '{{count}} files confirmed. Check {{file}} in the study list before selecting it again. Unsent files remain in the queue.',
                { count: completed, file: selectedFiles[failedIndex]?.name ?? '' },
              )
            : t(
                'uploadStopped',
                '{{count}} files confirmed. Upload stopped before sending the next file. Unsent files remain in the queue.',
                { count: completed },
              ),
        );
        // Reconcile even after an abort, but do not perform authorized UI actions in a stale session.
        if (!isCurrent(abortController)) return;
        void Promise.resolve()
          .then(() => mutate())
          .catch(() => {
            /* The study list exposes its refresh error. */
          });
        showSnackbar({
          title: t('uploadStudiesError', 'The images could not be uploaded'),
          kind: 'error',
          isLowContrast: false,
          subtitle: t(
            'imagingOperationFailed',
            'The operation could not be completed. Refresh and check the result before trying again.',
          ),
        });
      } finally {
        if (pendingUpload.current === abortController) pendingUpload.current = null;
        finish(abortController);
      }
    },
    [servers, selectedFiles, t, closeWorkspace, patientUuid, mutate, start, isCurrent, finish],
  );

  return (
    <Form className={styles.form} encType="multipart/form-data" onSubmit={handleSubmit(onSubmit)} id="uploadStudies">
      {isTablet ? (
        <Row className={styles.header}>
          <ExtensionSlot name="patient-details-header-slot" state={patientState} />
        </Row>
      ) : null}
      <div className={styles.container}>
        <ImagingServerNotice isLoading={isLoadingServers} isUnavailable={!!serversError} servers={servers} />
        {uploadIssue && <InlineNotification kind="warning" lowContrast hideCloseButton title={uploadIssue} />}
        <div className={styles.fields}>
          <ResponsiveWrapper>
            <Controller
              name="configurationId"
              control={control}
              render={({ field }) => (
                <ImagingServerSelect
                  {...field}
                  disabled={isSubmitting || isPending || !canWrite}
                  invalid={!!errors.configurationId}
                  invalidText={errors.configurationId?.message}
                  servers={servers}
                />
              )}
            />
          </ResponsiveWrapper>
          <div data-testid="upload-studies-fileuploader">
            <p className={styles.fileHelp}>
              {t('selectDicomFiles', 'Select DICOM files (.dcm). Maximum size per file:')}{' '}
              {maxUploadImageDataSize / 1000000} MB
            </p>
            <FileUploaderButton
              name="files"
              labelText={t('chooseFiles', 'Choose Files')}
              disableLabelChanges
              multiple
              accept={['.dcm']}
              disabled={isSubmitting || isPending || !canWrite}
              onChange={(event: ChangeEvent<HTMLInputElement>) => {
                const files = Array.from(event.target.files ?? []);
                setSelectedFiles((previous) => [...previous, ...files]);
                event.target.value = '';
              }}
            />
            <div className={styles.files}>
              {selectedFiles.map((file, index) => (
                <FileUploaderItem
                  key={`${file.name}-${index}`}
                  name={file.name}
                  status={isSubmitting || isPending ? 'uploading' : 'edit'}
                  iconDescription={t('removeFile', 'Remove file')}
                  onDelete={() =>
                    setSelectedFiles((files) => files.filter((_, selectedIndex) => selectedIndex !== index))
                  }
                />
              ))}
            </div>
          </div>
        </div>
        {isSubmitting ? (
          <div data-testid="upload-studies-loading">
            <InlineLoading description={t('uploadingStudies', 'Uploading studies...')} />
          </div>
        ) : null}
      </div>
      <ButtonSet className={styles.buttonSet}>
        <Button
          className={styles.button}
          type="button"
          kind="secondary"
          onClick={() => closeWorkspace()}
          data-testid="upload-studies-cancel"
          disabled={isSubmitting || isPending}
        >
          {t('cancel', 'Cancel')}
        </Button>
        <Button
          className={styles.button}
          type="submit"
          kind="primary"
          data-testid="upload-studies-submit"
          disabled={isSubmitting || isPending || !canWrite || !servers?.length}
        >
          {isSubmitting ? <InlineLoading description={t('uploading', 'Uploading') + '...'} /> : t('upload', 'Upload')}
        </Button>
      </ButtonSet>
    </Form>
  );
};

export default UploadStudiesWorkspace;
