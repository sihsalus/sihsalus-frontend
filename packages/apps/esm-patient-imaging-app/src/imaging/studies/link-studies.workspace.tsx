import { Button, ButtonSet, Form, InlineLoading, RadioButton, RadioButtonGroup, Row } from '@carbon/react';
import { zodResolver } from '@hookform/resolvers/zod';
import { ExtensionSlot, launchWorkspace, ResponsiveWrapper, showSnackbar, useLayoutType } from '@openmrs/esm-framework';
import { type DefaultPatientWorkspaceProps } from '@openmrs/esm-patient-common-lib';
import React, { useCallback, useEffect, useMemo } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { getLinkStudies, useOrthancConfigurations } from '../../api';
import { type OrthancConfiguration } from '../../types';
import ImagingServerNotice from '../components/imaging-server-notice.component';
import ImagingServerSelect from '../components/imaging-server-select.component';
import { assignStudiesFormWorkspace } from '../constants';
import styles from '../imaging-form.scss';
import { useImagingOperation } from '../utils/use-imaging-operation';

const LinkStudiesWorkspace: React.FC<DefaultPatientWorkspaceProps> = ({ patientUuid, closeWorkspace, setTitle }) => {
  const { t } = useTranslation();
  const { start, isCurrent, finish, isPending, canWrite } = useImagingOperation(patientUuid);
  const isTablet = useLayoutType() === 'tablet';
  useEffect(() => setTitle?.(t('linkStudiesTitle', 'Link studies')), [setTitle, t]);
  const { data: servers, error: serversError, isLoading: isLoadingServers } = useOrthancConfigurations();
  const patientState = useMemo(() => ({ patientUuid }), [patientUuid]);

  const linkStudiesFormSchema = useMemo(
    () =>
      z.object({
        fetchOption: z.enum(['all', 'newest']),
        configurationId: z.string().nonempty(t('selectValidServer', 'Select the imaging server')),
      }),
    [t],
  );

  type LinkStudiesFormData = z.infer<typeof linkStudiesFormSchema>;

  const {
    control,
    handleSubmit,
    reset,
    resetField,
    formState: { errors },
  } = useForm<LinkStudiesFormData>({
    mode: 'all',
    resolver: zodResolver(linkStudiesFormSchema),
    defaultValues: { configurationId: '', fetchOption: 'newest' },
  });

  // biome-ignore lint/correctness/useExhaustiveDependencies: Changing patients must discard the previous patient's form selection.
  useEffect(() => {
    reset();
  }, [patientUuid, reset]);

  useEffect(() => {
    if (servers?.length === 1) resetField('configurationId', { defaultValue: String(servers[0].id) });
  }, [servers, resetField]);

  const fetchOptions = useMemo(
    () => [
      { id: 'newest', display: t('newest', 'New ones since the last search') },
      { id: 'all', display: t('all', 'All of them (it may take a while)') },
    ],
    [t],
  );

  const onSubmit = useCallback(
    async ({ fetchOption, configurationId }: LinkStudiesFormData) => {
      const configuration = servers?.find(({ id }) => String(id) === configurationId);
      if (!configuration) return;

      const abortController = start();
      if (!abortController) return;

      try {
        await getLinkStudies(fetchOption, configuration, abortController);
        if (!isCurrent(abortController)) return;
        closeWorkspace();
        launchWorkspace<DefaultPatientWorkspaceProps & { configuration: OrthancConfiguration }>(
          assignStudiesFormWorkspace,
          { configuration, patientUuid },
        );
      } catch {
        if (!isCurrent(abortController)) return;
        showSnackbar({
          title: t('linkStudiesError', 'The studies could not be searched'),
          kind: 'error',
          isLowContrast: false,
          subtitle: t(
            'imagingOperationFailed',
            'The operation could not be completed. Refresh and check the result before trying again.',
          ),
        });
      } finally {
        finish(abortController);
      }
    },
    [servers, closeWorkspace, t, patientUuid, start, isCurrent, finish],
  );

  return (
    <Form className={styles.form} onSubmit={handleSubmit(onSubmit)} id="linkStudies">
      {isTablet ? (
        <Row className={styles.header}>
          <ExtensionSlot name="patient-details-header-slot" state={patientState} />
        </Row>
      ) : null}
      <div className={styles.container}>
        <ImagingServerNotice isLoading={isLoadingServers} isUnavailable={!!serversError} servers={servers} />
        <div className={styles.fields}>
          <ResponsiveWrapper>
            <Controller
              name="fetchOption"
              control={control}
              render={({ field: { value, onChange } }) => (
                <RadioButtonGroup
                  legendText={t('linkFetchOption', 'Studies to search for')}
                  name="linkFetchOption"
                  onChange={onChange}
                  orientation="vertical"
                  valueSelected={value}
                >
                  {fetchOptions.map(({ id, display }) => (
                    <RadioButton key={id} id={id} labelText={display} value={id} />
                  ))}
                </RadioButtonGroup>
              )}
            />
          </ResponsiveWrapper>
          <ResponsiveWrapper>
            <Controller
              name="configurationId"
              control={control}
              render={({ field }) => (
                <ImagingServerSelect
                  {...field}
                  disabled={isPending}
                  invalid={!!errors.configurationId}
                  invalidText={errors.configurationId?.message}
                  servers={servers}
                />
              )}
            />
          </ResponsiveWrapper>
        </div>
        {isPending && <InlineLoading description={t('linkingStudies', 'Searching for studies...')} />}
      </div>
      <ButtonSet className={styles.buttonSet}>
        <Button
          className={styles.button}
          kind="secondary"
          type="button"
          onClick={() => closeWorkspace()}
          disabled={isPending}
        >
          {t('cancel', 'Cancel')}
        </Button>
        <Button
          className={styles.button}
          kind="primary"
          type="submit"
          disabled={isPending || !canWrite || !servers?.length}
        >
          {t('fetchStudy', 'Search for studies')}
        </Button>
      </ButtonSet>
    </Form>
  );
};

export default LinkStudiesWorkspace;
