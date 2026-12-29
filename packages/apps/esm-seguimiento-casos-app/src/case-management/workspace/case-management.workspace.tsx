import {
  Button,
  ButtonSet,
  ComboBox,
  Form,
  InlineLoading,
  InlineNotification,
  Select,
  SelectItem,
  Stack,
} from '@carbon/react';
import {
  type DefaultWorkspaceProps,
  ExtensionSlot,
  getUserFacingErrorMessage,
  OpenmrsDatePicker,
  showSnackbar,
  useSession,
} from '@openmrs/esm-framework';
import React, { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { type NewCase, saveCase, useCaseManagers, useCaseTypes, usePatientCases } from './case-management.resource';
import styles from './case-management.scss';
import PatientInfo from './patient-info.component';

const CaseManagementForm: React.FC<DefaultWorkspaceProps> = ({
  closeWorkspace,
  closeWorkspaceWithSavedChanges,
  promptBeforeClosing,
}) => {
  const { t } = useTranslation();
  const { user } = useSession();
  const { refresh } = usePatientCases(user?.person?.uuid);
  const managers = useCaseManagers(user?.person);
  const { caseTypes, error: typesError } = useCaseTypes();
  const isNotConfigured = caseTypes?.length === 0;

  const {
    control,
    handleSubmit,
    formState: { isDirty, isSubmitting },
  } = useForm<NewCase>({
    defaultValues: { patient: '', manager: user?.person?.uuid ?? '', type: '', startDate: new Date() },
  });

  useEffect(() => {
    promptBeforeClosing(() => isDirty);
  }, [isDirty, promptBeforeClosing]);

  const onSubmit = async (newCase: NewCase) => {
    try {
      await saveCase(newCase);
      void refresh();
      showSnackbar({ isLowContrast: true, kind: 'success', title: t('savedRlship', 'Follow-up saved successfully') });
      closeWorkspaceWithSavedChanges();
    } catch (error) {
      showSnackbar({
        kind: 'error',
        title: t('caseNotSaved', 'The follow-up was not saved'),
        subtitle: getUserFacingErrorMessage(error, t('tryAgain', 'Try again.')),
      });
    }
  };

  return (
    <div className={styles.workspace}>
      {/* The patient search brings its own form, so it stays outside the one that saves the case. */}
      <Controller
        name="patient"
        control={control}
        rules={{ required: t('patientRequired', 'Select a patient') }}
        render={({ field, fieldState }) => (
          <section aria-label={t('patient', 'Patient')} className={styles.fields} ref={field.ref} tabIndex={-1}>
            <h2 className={styles.label}>{t('patient', 'Patient')}</h2>
            {field.value ? (
              <PatientInfo onChange={() => field.onChange('')} patientUuid={field.value} />
            ) : (
              <ExtensionSlot
                name="patient-search-bar-slot"
                state={{ buttonProps: { kind: 'secondary' }, selectPatientAction: field.onChange }}
              />
            )}
            {fieldState.error ? (
              <p className={styles.invalid} role="alert">
                {fieldState.error.message}
              </p>
            ) : null}
          </section>
        )}
      />
      <Form className={styles.form} onSubmit={handleSubmit(onSubmit)}>
        <Stack className={styles.fields} gap={6}>
          <Controller
            name="manager"
            control={control}
            rules={{ required: t('managerRequired', 'Select who does the follow-up') }}
            render={({ field, fieldState }) => (
              <ComboBox
                id="case-manager"
                invalid={Boolean(fieldState.error)}
                invalidText={fieldState.error?.message}
                items={managers}
                itemToString={(item) => item?.text ?? ''}
                onChange={({ selectedItem }) => field.onChange(selectedItem?.id ?? '')}
                placeholder={t('selectCaseManager', 'Select follow-up owner')}
                ref={field.ref}
                selectedItem={managers.find(({ id }) => id === field.value) ?? null}
                titleText={t('manager', 'Follow-up owner')}
              />
            )}
          />
          <Controller
            name="type"
            control={control}
            rules={{ required: t('roleRequired', 'Select the role') }}
            render={({ field, fieldState }) => (
              <Select
                {...field}
                disabled={!caseTypes?.length}
                id="case-type"
                invalid={Boolean(fieldState.error)}
                invalidText={fieldState.error?.message}
                labelText={t('role', 'Role of the follow-up owner')}
              >
                <SelectItem text={t('selectRole', 'Select the role')} value="" />
                {caseTypes?.map(({ uuid, displayAIsToB }) => (
                  <SelectItem key={uuid} text={displayAIsToB} value={uuid} />
                ))}
              </Select>
            )}
          />
          {isNotConfigured || typesError ? (
            <InlineNotification
              hideCloseButton
              kind="error"
              lowContrast
              title={
                isNotConfigured
                  ? t('rolesNotConfigured', 'No role is configured for follow-ups. Contact the administrator.')
                  : t('rolesNotLoaded', 'The roles could not be loaded. Close this form and open it again.')
              }
            />
          ) : null}
          <Controller
            name="startDate"
            control={control}
            rules={{ required: t('startDateRequired', 'Enter the start date') }}
            render={({ field, fieldState }) => (
              <OpenmrsDatePicker
                {...field}
                id="case-start-date"
                invalid={Boolean(fieldState.error)}
                invalidText={fieldState.error?.message}
                labelText={t('startDate', 'Start Date')}
                maxDate={new Date()}
              />
            )}
          />
        </Stack>
        <ButtonSet className={styles.buttonSet}>
          <Button className={styles.button} kind="secondary" onClick={() => closeWorkspace()}>
            {t('discard', 'Discard')}
          </Button>
          <Button className={styles.button} disabled={isSubmitting || !caseTypes?.length} type="submit">
            {isSubmitting ? <InlineLoading description={t('saving', 'Saving...')} /> : t('save', 'Save')}
          </Button>
        </ButtonSet>
      </Form>
    </div>
  );
};

export default CaseManagementForm;
