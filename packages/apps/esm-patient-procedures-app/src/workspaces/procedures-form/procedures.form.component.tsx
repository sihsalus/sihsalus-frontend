import {
  Button,
  ButtonSet,
  ComboBox,
  ContentSwitcher,
  Form,
  FormGroup,
  InlineLoading,
  InlineNotification,
  NumberInput,
  Stack,
  Switch,
  TextArea,
} from '@carbon/react';
import {
  getUserFacingErrorMessage,
  ResponsiveWrapper,
  showSnackbar,
  useConfig,
  useLayoutType,
} from '@openmrs/esm-framework';
import {
  getCompatibleUserFacingErrorMessage,
  shouldPreventPlainNumberKey,
  shouldPreventPlainNumberPaste,
  validatePlainNumberInput,
} from '@openmrs/esm-utils';
import classNames from 'classnames';
import dayjs from 'dayjs';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Controller, useFormContext, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { ConceptSearchField } from '../../components/concept-search-field/concept-search-field.component';
import { DateTimeField } from '../../components/date-time-field/date-time-field.component';
import type { ConfigObject } from '../../config-schema';
import {
  saveProcedure,
  updateProcedure,
  useConceptSearch,
  useConceptSearchField,
  useMutatePatientProcedures,
  useProcedureTypes,
} from '../../procedures.resource';
import type { ConceptReference, Procedure, ProcedureType } from '../../types';
import styles from './procedures-form.scss';
import type { ProceduresFormSchema } from './procedures-form.workspace';

type ProceduresFormComponentProps = {
  closeWorkspace: () => void;
  closeWorkspaceAfterSave: () => void;
  procedure?: Procedure;
  patientUuid: string;
};

const ProceduresFormComponent: React.FC<ProceduresFormComponentProps> = ({
  closeWorkspace,
  closeWorkspaceAfterSave,
  patientUuid,
  procedure,
}) => {
  const { t } = useTranslation();
  const {
    procedureConceptUuid,
    procedureConceptSourceType,
    bodySiteConceptUuid,
    bodySiteConceptSourceType,
    statusConceptUuid,
    statusConceptSourceType,
    durationUnitConceptUuid,
    durationUnitConceptSourceType,
  } = useConfig<ConfigObject>();
  const mutate = useMutatePatientProcedures(patientUuid);

  const {
    handleSubmit,
    control,
    formState: { errors, isSubmitted },
    getValues,
    setValue,
    trigger,
  } = useFormContext<ProceduresFormSchema>();

  const { procedureTypes, isLoading: isLoadingProcedureTypes, error: procedureTypesError } = useProcedureTypes();

  const today = useMemo(() => new Date(), []);
  const watchedStartDateTime = useWatch({ control, name: 'startDateTime' });
  const endDateMin = useMemo(() => {
    if (!watchedStartDateTime) return undefined;
    const startOfDay = new Date(watchedStartDateTime);
    startOfDay.setHours(0, 0, 0, 0);
    return startOfDay;
  }, [watchedStartDateTime]);

  const isTablet = useLayoutType() === 'tablet';
  const [isSubmittingForm, setIsSubmittingForm] = useState(false);
  const [isStartDateKnown, setIsStartDateKnown] = useState(!getValues('estimatedStartDate'));
  const initialEstimatedDate = getValues('estimatedStartDate');
  const [estimatedYear, setEstimatedYear] = useState(initialEstimatedDate?.split('-')[0] ?? '');
  const [estimatedMonth, setEstimatedMonth] = useState(initialEstimatedDate?.split('-')[1] ?? '');

  useEffect(() => {
    const value =
      !isStartDateKnown && estimatedYear ? (estimatedMonth ? `${estimatedYear}-${estimatedMonth}` : estimatedYear) : '';
    setValue('estimatedStartDate', value, { shouldDirty: true });
    if (isSubmitted) {
      trigger('startDateTime');
    }
  }, [isStartDateKnown, estimatedYear, estimatedMonth, setValue, isSubmitted, trigger]);

  const yearOptions = useMemo(() => {
    const currentYear = new Date().getFullYear();
    return Array.from({ length: currentYear - 1900 + 1 }, (_, i) => ({
      id: String(currentYear - i),
      label: String(currentYear - i),
    }));
  }, []);

  const monthOptions = useMemo(
    () => [
      { id: '01', label: t('january', 'January') },
      { id: '02', label: t('february', 'February') },
      { id: '03', label: t('march', 'March') },
      { id: '04', label: t('april', 'April') },
      { id: '05', label: t('may', 'May') },
      { id: '06', label: t('june', 'June') },
      { id: '07', label: t('july', 'July') },
      { id: '08', label: t('august', 'August') },
      { id: '09', label: t('september', 'September') },
      { id: '10', label: t('october', 'October') },
      { id: '11', label: t('november', 'November') },
      { id: '12', label: t('december', 'December') },
    ],
    [t],
  );

  const procedureField = useConceptSearchField({ uuid: procedureConceptUuid, sourceType: procedureConceptSourceType });
  const bodySiteField = useConceptSearchField({ uuid: bodySiteConceptUuid, sourceType: bodySiteConceptSourceType });

  const [procedureConcept, setProcedureConcept] = useState<ConceptReference | null>(
    procedure?.procedureCoded?.uuid ? procedure.procedureCoded : null,
  );
  const [bodySiteConcept, setBodySiteConcept] = useState<ConceptReference | null>(
    procedure?.bodySite?.uuid ? procedure.bodySite : null,
  );
  const {
    searchResults: statusOptions,
    isSearching: isLoadingStatusOptions,
    error: statusOptionsError,
  } = useConceptSearch('', {
    uuid: statusConceptUuid,
    sourceType: statusConceptSourceType,
  });

  const { searchResults: durationUnitOptions, error: durationUnitOptionsError } = useConceptSearch('', {
    uuid: durationUnitConceptUuid,
    sourceType: durationUnitConceptSourceType,
  });

  const [errorSaving, setErrorSaving] = useState(null);

  const handleSave = useCallback(async () => {
    setIsSubmittingForm(true);
    const procedureType = getValues('procedureType');
    const startDateTime = getValues('startDateTime');
    const endDateTime = getValues('endDateTime');
    const notes = getValues('notes');
    const duration = getValues('duration');
    const durationUnit = getValues('durationUnit');

    const estimatedStartDate = getValues('estimatedStartDate');
    const hasDuration = typeof duration === 'number' && !Number.isNaN(duration);
    // An edit that keeps an estimated date still sends the start the server derived; the server recalculates it.
    const derivedStart = estimatedStartDate && procedure?.estimatedStartDate ? procedure.startDateTime : null;
    const start = startDateTime ?? derivedStart;

    const payload = {
      procedureCoded: getValues('procedureCoded'),
      procedureType: procedureType,
      bodySite: getValues('bodySite') || null,
      startDateTime: start ? dayjs(start).format() : null,
      endDateTime: endDateTime ? dayjs(endDateTime).format() : null,
      status: getValues('status'),
      notes: notes,
      estimatedStartDate: estimatedStartDate || null,
      duration: hasDuration ? duration : null,
      durationUnit: hasDuration && durationUnit ? durationUnit : null,
    };

    try {
      if (procedure?.uuid) {
        await updateProcedure(procedure.uuid, payload);
      } else {
        await saveProcedure({ ...payload, patient: patientUuid });
      }
    } catch (error) {
      setIsSubmittingForm(false);
      setErrorSaving(error);
      return;
    }
    const title = procedure?.uuid ? t('procedureUpdated', 'Procedure updated') : t('procedureSaved', 'Procedure saved');
    try {
      await mutate();
      showSnackbar({
        kind: 'success',
        title,
        subtitle: procedure?.uuid
          ? t('procedureUpdatesNowVisible', 'Changes to the procedure are now visible on the Procedures page')
          : t('procedureNowVisible', 'It is now visible on the Procedures page'),
      });
    } catch {
      showSnackbar({
        kind: 'warning',
        title,
        subtitle: t(
          'procedureRefreshFailed',
          'The procedure was saved, but the list could not refresh. Reload the page; do not repeat the action.',
        ),
      });
    }
    closeWorkspaceAfterSave();
  }, [closeWorkspaceAfterSave, getValues, mutate, patientUuid, procedure, t]);

  const onError = () => setIsSubmittingForm(false);

  return (
    <Form className={styles.form} onSubmit={handleSubmit(handleSave, onError)}>
      <div className={styles.formContainer}>
        <Stack gap={7}>
          <FormGroup legendText={<RequiredFieldLabel label={t('procedure', 'Procedure')} />}>
            <ConceptSearchField
              label={t('enterProcedure', 'Enter procedure')}
              placeholder={t('searchProcedures', 'Search procedures')}
              field={procedureField}
              selectedConcept={procedureConcept}
              onChange={(concept) => {
                setProcedureConcept(concept);
                setValue('procedureCoded', concept?.uuid ?? '', { shouldDirty: true, shouldValidate: true });
              }}
              invalid={Boolean(errors.procedureCoded)}
              invalidText={errors.procedureCoded?.message}
            />
          </FormGroup>

          <FormGroup legendText={<RequiredFieldLabel label={t('procedureType', 'Procedure type')} />}>
            {isLoadingProcedureTypes ? (
              <InlineLoading className={styles.loader} description={t('loading', 'Loading') + '...'} />
            ) : (
              <Controller
                name="procedureType"
                control={control}
                render={({ field, fieldState }) => (
                  <ResponsiveWrapper>
                    <ComboBox
                      id="procedureType"
                      titleText=""
                      aria-label={t('procedureType', 'Procedure type')}
                      placeholder={t('selectProcedureType', 'Select procedure type')}
                      items={procedureTypes}
                      disabled={Boolean(procedureTypesError) || procedureTypes.length === 0}
                      itemToString={(item: ProcedureType) => item?.name ?? ''}
                      selectedItem={procedureTypes.find((pt) => pt.uuid === field.value) ?? null}
                      onChange={({ selectedItem }: { selectedItem: ProcedureType | null }) =>
                        field.onChange(selectedItem?.uuid ?? '')
                      }
                      invalid={Boolean(fieldState.error)}
                      invalidText={fieldState.error?.message}
                    />
                  </ResponsiveWrapper>
                )}
              />
            )}
            {procedureTypesError && (
              <p className={styles.errorMessage}>
                {t('procedureTypesLoadFailed', 'Could not load procedure types. Please try again.')}
              </p>
            )}
            {!isLoadingProcedureTypes && !procedureTypesError && procedureTypes.length === 0 && (
              <p className={styles.errorMessage}>
                {t('noProcedureTypesConfigured', 'No procedure types are configured.')}
              </p>
            )}
          </FormGroup>

          <FormGroup legendText={<RequiredFieldLabel label={t('bodySite', 'Body site')} />}>
            <ConceptSearchField
              label={t('enterBodySite', 'Enter body site')}
              placeholder={t('searchBodySites', 'Search body sites')}
              field={bodySiteField}
              selectedConcept={bodySiteConcept}
              onChange={(concept) => {
                setBodySiteConcept(concept);
                setValue('bodySite', concept?.uuid ?? '', { shouldDirty: true, shouldValidate: true });
              }}
              invalid={Boolean(errors.bodySite)}
              invalidText={errors.bodySite?.message}
            />
          </FormGroup>
          <FormGroup legendText={t('isStartDateKnown', 'Is start date known?')}>
            <ContentSwitcher
              size="md"
              selectedIndex={isStartDateKnown ? 0 : 1}
              onChange={({ index }: { index: number }) => {
                const isKnown = index === 0;
                setIsStartDateKnown(isKnown);

                if (!isKnown) {
                  setValue('startDateTime', null, { shouldDirty: true });
                }

                setEstimatedYear('');
                setEstimatedMonth('');
              }}
            >
              <Switch name="yes">{t('yes', 'Yes')}</Switch>
              <Switch name="no">{t('no', 'No')}</Switch>
            </ContentSwitcher>
          </FormGroup>

          {isStartDateKnown && (
            <FormGroup legendText={<RequiredFieldLabel label={t('startDateAndTime', 'Start date and time')} />}>
              <Controller
                name="startDateTime"
                control={control}
                render={({ field, fieldState }) => (
                  <DateTimeField
                    idPrefix="startDateTime"
                    value={field.value}
                    onChange={field.onChange}
                    invalid={Boolean(fieldState.error?.message)}
                    invalidText={fieldState.error?.message}
                    maxDate={today}
                  />
                )}
              />
            </FormGroup>
          )}

          {!isStartDateKnown && (
            <FormGroup legendText={t('estimatedStartDate', 'Estimated start date')}>
              <div className={styles.twoColumnGroup}>
                <ResponsiveWrapper>
                  <ComboBox
                    id="estimatedYear"
                    titleText={<RequiredFieldLabel label={t('year', 'Year')} />}
                    placeholder={t('selectYear', 'Select year')}
                    items={yearOptions}
                    itemToString={(item: { id: string; label: string }) => item?.label ?? ''}
                    selectedItem={yearOptions.find((y) => y.id === estimatedYear) ?? null}
                    onChange={({ selectedItem }: { selectedItem: { id: string; label: string } | null }) =>
                      setEstimatedYear(selectedItem?.id ?? '')
                    }
                    invalid={Boolean(errors.startDateTime)}
                    invalidText={errors.startDateTime?.message}
                  />
                </ResponsiveWrapper>
                <ResponsiveWrapper>
                  <ComboBox
                    id="estimatedMonth"
                    titleText={t('monthOptional', 'Month (optional)')}
                    placeholder={t('selectMonth', 'Select month (optional)')}
                    items={monthOptions}
                    itemToString={(item: { id: string; label: string }) => item?.label ?? ''}
                    selectedItem={monthOptions.find((m) => m.id === estimatedMonth) ?? null}
                    onChange={({ selectedItem }: { selectedItem: { id: string; label: string } | null }) =>
                      setEstimatedMonth(selectedItem?.id ?? '')
                    }
                  />
                </ResponsiveWrapper>
              </div>
            </FormGroup>
          )}

          <FormGroup legendText={t('endDateAndTime', 'End date and time')}>
            <Controller
              name="endDateTime"
              control={control}
              render={({ field, fieldState }) => (
                <DateTimeField
                  idPrefix="endDateTime"
                  value={field.value}
                  onChange={field.onChange}
                  invalid={Boolean(fieldState.error?.message)}
                  invalidText={fieldState.error?.message}
                  minDate={endDateMin}
                />
              )}
            />
          </FormGroup>

          <FormGroup legendText={t('procedureDuration', 'Procedure duration')}>
            <div className={styles.twoColumnGroup}>
              <Controller
                name="duration"
                control={control}
                render={({ field: { onChange, value, ref, name }, fieldState }) => (
                  <ResponsiveWrapper>
                    <NumberInput
                      id="duration"
                      name={name}
                      ref={ref}
                      label={t('durationValue', 'Duration')}
                      placeholder={t('enterDuration', 'Enter duration')}
                      min={1}
                      hideSteppers
                      allowEmpty
                      invalid={Boolean(fieldState.error)}
                      invalidText={fieldState.error?.message}
                      value={value ?? ''}
                      onChange={(_event, { value: nextValue }: { value: number | string }) => {
                        if (nextValue == null || nextValue === '') {
                          onChange(null);
                          return;
                        }
                        onChange(
                          validatePlainNumberInput(nextValue, { min: 1, nonNegative: true }).parsedValue ?? null,
                        );
                      }}
                      onKeyDown={(event) => {
                        if (event.ctrlKey || event.metaKey || event.altKey) {
                          return;
                        }
                        if (shouldPreventPlainNumberKey(event.key, { nonNegative: true })) {
                          event.preventDefault();
                        }
                      }}
                      onPaste={(event) => {
                        if (
                          shouldPreventPlainNumberPaste(event.clipboardData.getData('text'), {
                            min: 1,
                            nonNegative: true,
                          })
                        ) {
                          event.preventDefault();
                        }
                      }}
                    />
                  </ResponsiveWrapper>
                )}
              />
              <Controller
                name="durationUnit"
                control={control}
                render={({ field, fieldState }) => (
                  <ResponsiveWrapper>
                    <ComboBox
                      id="durationUnit"
                      titleText={t('durationUnit', 'Duration unit')}
                      placeholder={t('selectDurationUnit', 'Select unit')}
                      items={durationUnitOptions}
                      itemToString={(item: ConceptReference) => item?.display ?? ''}
                      selectedItem={durationUnitOptions.find((option) => option.uuid === field.value) ?? null}
                      onChange={({ selectedItem }: { selectedItem: ConceptReference | null }) =>
                        field.onChange(selectedItem?.uuid ?? null)
                      }
                      invalid={Boolean(fieldState.error)}
                      invalidText={fieldState.error?.message}
                    />
                  </ResponsiveWrapper>
                )}
              />
              {durationUnitOptionsError && (
                <p className={styles.errorMessage}>
                  {t('durationUnitOptionsLoadFailed', 'Could not load duration unit options. Please try again.')}
                </p>
              )}
            </div>
          </FormGroup>

          <FormGroup legendText={<RequiredFieldLabel label={t('status', 'Status')} />}>
            <Controller
              name="status"
              control={control}
              render={({ field, fieldState }) => (
                <ResponsiveWrapper>
                  <ComboBox
                    id="status"
                    titleText=""
                    aria-label={t('status', 'Status')}
                    placeholder={t('selectStatus', 'Select status')}
                    items={statusOptions}
                    disabled={isLoadingStatusOptions}
                    itemToString={(item: ConceptReference) => item?.display ?? ''}
                    selectedItem={statusOptions.find((option) => option.uuid === field.value) ?? null}
                    onChange={({ selectedItem }: { selectedItem: ConceptReference | null }) =>
                      field.onChange(selectedItem?.uuid ?? null)
                    }
                    invalid={Boolean(fieldState.error)}
                    invalidText={fieldState.error?.message}
                  />
                </ResponsiveWrapper>
              )}
            />
            {isLoadingStatusOptions && (
              <InlineLoading className={styles.loader} description={t('loading', 'Loading') + '...'} />
            )}
            {statusOptionsError && (
              <p className={styles.errorMessage}>
                {t('statusOptionsLoadFailed', 'Could not load status options. Please try again.')}
              </p>
            )}
            {!isLoadingStatusOptions && !statusOptionsError && statusOptions.length === 0 && (
              <p className={styles.errorMessage}>
                {t('noStatusOptionsConfigured', 'No procedure status options are configured.')}
              </p>
            )}
          </FormGroup>

          <FormGroup legendText={t('notes', 'Notes')}>
            <Controller
              name="notes"
              control={control}
              render={({ field, fieldState }) => (
                <ResponsiveWrapper>
                  <TextArea
                    {...field}
                    id="notes"
                    labelText=""
                    placeholder={t('enterNotes', 'Enter notes (optional)')}
                    invalid={Boolean(fieldState.error)}
                    invalidText={fieldState.error?.message}
                  />
                </ResponsiveWrapper>
              )}
            />
          </FormGroup>
        </Stack>
      </div>
      <div className={styles.submitButtons}>
        {errorSaving ? (
          <div className={styles.errorContainer}>
            <InlineNotification
              role="alert"
              kind="error"
              lowContrast
              title={t('errorSavingProcedure', 'Could not confirm procedure saving')}
              subtitle={getCompatibleUserFacingErrorMessage(
                errorSaving,
                t('checkProcedureBeforeRetry', 'Check the procedure before trying again.'),
                { log: false },
                getUserFacingErrorMessage,
              )}
            />
          </div>
        ) : null}
        <ButtonSet className={classNames({ [styles.tablet]: isTablet, [styles.desktop]: !isTablet })}>
          <Button className={styles.button} kind="secondary" onClick={() => closeWorkspace()}>
            {t('cancel', 'Cancel')}
          </Button>
          <Button className={styles.button} disabled={isSubmittingForm} kind="primary" type="submit">
            {isSubmittingForm ? (
              <InlineLoading className={styles.spinner} description={t('saving', 'Saving') + '...'} />
            ) : (
              <span>{t('saveAndClose', 'Save & close')}</span>
            )}
          </Button>
        </ButtonSet>
      </div>
    </Form>
  );
};

const RequiredFieldLabel = ({ label }: { label: string }) => {
  const { t } = useTranslation();
  return (
    <span>
      {label}
      <span title={t('required', 'Required')} className={styles.required}>
        *
      </span>
    </span>
  );
};

export default ProceduresFormComponent;
