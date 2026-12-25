import { getUserFacingErrorMessage, restBaseUrl, showSnackbar, useConfig } from '@openmrs/esm-framework';
import dayjs from 'dayjs';
import React, { useState } from 'react';
import { useController, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { type ConfigObject } from '../../config-schema';
import { today } from '../../constants';
import { ResourceRepresentation } from '../../core/api/api';
import { BatchJobTypeReport } from '../../core/api/types/BatchJob';
import {
  CheckboxField,
  CheckboxListField,
  ChoiceField,
  DateField,
  FieldGrid,
  type FieldOption,
  FieldWithDetails,
  SelectField,
  TextField,
  WholeRow,
} from '../../core/components/form-fields/form-fields.component';
import {
  FormLoader,
  type FormNotice,
  SaveButtons,
  StockForm,
  type StockFormProps,
  usePromptBeforeClosing,
} from '../../core/components/stock-form/stock-form.component';
import { formatDay } from '../../core/utils/calendar-day';
import { translateStockLocation } from '../../core/utils/translationUtils';
import { createBatchJob } from '../../stock-batch/stock-batch.resource';
import { useConcept, useStockTagLocations } from '../../stock-lookups/stock-lookups.resource';
import { useStockSources } from '../../stock-sources/stock-sources.resource';
import { handleMutate } from '../../utils';
import { getReportTexts, type ReportParameter, type ReportType } from '../ReportType';
import { useReportTypes } from '../stock-reports.resource';
import {
  getDefaultLimit,
  getDefaultPeriod,
  getPeriodKind,
  type ReportAnswer,
  type ReportFormValues,
  writeEnd,
  writeParameters,
  writeStart,
} from './create-stock-report.resource';
import { ItemPicker, PatientPicker } from './report-pickers.component';

const everyFulfillment = ['Full', 'Partial', 'None'];

type ReportEditorProps = Omit<StockFormProps, 'formKey'> & { reportTypes: Array<ReportType> };

const ReportEditor: React.FC<ReportEditorProps> = ({
  closeWorkspace,
  closeWorkspaceWithSavedChanges,
  promptBeforeClosing,
  reportTypes,
}) => {
  const { t } = useTranslation();
  const { stockItemCategoryUUID } = useConfig<ConfigObject>();
  const { items: categories } = useConcept(stockItemCategoryUUID);
  const { stockLocations } = useStockTagLocations();
  const { items: sources } = useStockSources({ totalCount: true, v: ResourceRepresentation.Default });
  const [notice, setNotice] = useState<FormNotice | null>(null);
  const {
    control,
    formState: { isDirty, isSubmitting },
    handleSubmit,
    setValue,
  } = useForm<ReportFormValues>({
    defaultValues: {
      ...getDefaultPeriod('days'),
      categoryUuid: '',
      date: today(),
      destinationUuid: '',
      fulfillment: everyFulfillment,
      groupBy: 'StockItemOnly',
      includesInside: false,
      item: null,
      limit: getDefaultLimit('days'),
      moving: 'MostMoving',
      patient: null,
      placeUuid: '',
      reorderPercentage: '0',
      sourceUuid: '',
      systemName: '',
    },
  });
  const { field: itemField } = useController({ control, name: 'item' });
  const { field: patientField } = useController({ control, name: 'patient' });
  const placeUuid = useWatch({ control, name: 'placeUuid' });
  const systemName = useWatch({ control, name: 'systemName' });
  const reportType = reportTypes.find((type) => type.systemName === systemName);
  const texts = getReportTexts(t, systemName);
  const kind = getPeriodKind(systemName);
  const required = t('required', 'Required');
  const forAll = t('leaveEmptyForAll', 'Leave it empty to include them all');

  usePromptBeforeClosing(isDirty, promptBeforeClosing);

  const takes = (parameter: ReportParameter) => Boolean(reportType?.parameters?.includes(parameter));
  const labels: Record<ReportParameter, string> = {
    ChildLocations: t('includesPlacesInside', 'Includes the places inside it'),
    Date: t('date', 'Date'),
    EndDate: {
      days: t('activeTo', 'Until'),
      expirations: t('expiresUntil', 'Expires until'),
      history: t('consumptionUntil', 'Consumption until'),
    }[kind],
    Fullfillment: t('amountDelivered', 'Amount delivered'),
    InventoryGroupBy: t('oneRowFor', 'One row for'),
    Limit: kind === 'history' ? t('monthsToForecast', 'Months to forecast') : t('howManyItems', 'How many items'),
    Location: t('stockPlace', 'Place'),
    MaxReorderLevelRatio: t('reorderPercentage', 'Percentage of the reorder level'),
    MostLeastMoving: t('order', 'Order'),
    Patient: t('patient', 'Patient'),
    StartDate: {
      days: t('activeFrom', 'From'),
      expirations: t('expiresFrom', 'Expires from'),
      history: t('consumptionFrom', 'Consumption from'),
    }[kind],
    StockItem: t('item', 'Item'),
    StockItemCategory: t('category', 'Category'),
    StockSource: t('operationSource', 'Comes from'),
    StockSourceDestination: t('operationDestination', 'Goes to'),
  };

  const placeOptions = stockLocations.map(({ id, name }) => ({ label: translateStockLocation(t, name), value: id }));
  const sourceOptions = (sources.results ?? []).map(({ name, uuid }) => ({ label: name, value: uuid }));
  const categoryOptions = (categories.answers ?? []).map(({ display, uuid }) => ({ label: display, value: uuid }));
  const groupOptions = [
    { label: t('item', 'Item'), value: 'StockItemOnly' },
    { label: t('itemAndPlace', 'Item and place'), value: 'LocationStockItem' },
    { label: t('itemPlaceAndBatch', 'Item, place and batch'), value: 'LocationStockItemBatchNo' },
  ];
  const movingOptions = [
    { label: t('mostDeliveredFirst', 'The most delivered first'), value: 'MostMoving' },
    { label: t('leastDeliveredFirst', 'The least delivered first'), value: 'LeastMoving' },
  ];
  const fulfillmentOptions = [
    { label: t('deliveredInFull', 'In full'), value: 'Full' },
    { label: t('deliveredInPart', 'In part'), value: 'Partial' },
    { label: t('notDelivered', 'Not delivered'), value: 'None' },
  ];

  const applyReport = (nextSystemName: string) => {
    const nextKind = getPeriodKind(nextSystemName);
    if (nextKind !== kind) {
      const { endDate, startDate } = getDefaultPeriod(nextKind);
      setValue('endDate', endDate);
      setValue('limit', getDefaultLimit(nextKind));
      setValue('startDate', startDate);
    }
  };

  const isWholeNumber = (typed: string, min: number, max: number) => {
    const number = /^\d+$/.test(typed.trim()) ? Number(typed) : Number.NaN;
    return (
      (number >= min && number <= max) ||
      t('wholeNumberBetween', 'Type a whole number between {{min}} and {{max}}', { max, min })
    );
  };

  const isPast = (day: Date) =>
    kind === 'expirations' || !dayjs(day).isAfter(dayjs()) || t('dateAfterToday', 'The date cannot be after today');

  const getAnswers = (values: ReportFormValues): Array<ReportAnswer> => {
    const getChosen = (options: Array<FieldOption>, ...chosen: Array<string>) =>
      options
        .filter(({ value }) => chosen.includes(value))
        .map(({ label }) => label)
        .join(', ');
    const hasEveryFulfillment = values.fulfillment.length === everyFulfillment.length;
    const answers: Array<Omit<ReportAnswer, 'label'>> = [
      { parameter: 'Date', text: formatDay(values.date), value: writeEnd(values.date, kind) },
      { parameter: 'StartDate', text: formatDay(values.startDate), value: writeStart(values.startDate, kind) },
      { parameter: 'EndDate', text: formatDay(values.endDate), value: writeEnd(values.endDate, kind) },
      {
        parameter: 'Location',
        text: getChosen(placeOptions, values.placeUuid) || t('allPlaces', 'All the places'),
        value: values.placeUuid,
      },
      {
        parameter: 'ChildLocations',
        text: t('yes', 'Yes'),
        value: values.placeUuid && values.includesInside ? 'true' : '',
      },
      {
        parameter: 'StockItemCategory',
        text: getChosen(categoryOptions, values.categoryUuid),
        value: values.categoryUuid,
      },
      { parameter: 'StockSource', text: getChosen(sourceOptions, values.sourceUuid), value: values.sourceUuid },
      {
        parameter: 'StockSourceDestination',
        text: getChosen(sourceOptions, values.destinationUuid),
        value: values.destinationUuid,
      },
      { parameter: 'StockItem', text: values.item?.name ?? '', value: values.item?.uuid ?? '' },
      { parameter: 'Patient', text: values.patient?.name ?? '', value: values.patient?.uuid ?? '' },
      {
        parameter: 'Fullfillment',
        text: hasEveryFulfillment
          ? t('allPrescriptions', 'All the prescriptions')
          : getChosen(fulfillmentOptions, ...values.fulfillment),
        value: hasEveryFulfillment ? 'All' : values.fulfillment.join(','),
      },
      { parameter: 'InventoryGroupBy', text: getChosen(groupOptions, values.groupBy), value: values.groupBy },
      { parameter: 'MostLeastMoving', text: getChosen(movingOptions, values.moving), value: values.moving },
      { parameter: 'Limit', text: values.limit.trim(), value: values.limit.trim() },
      {
        parameter: 'MaxReorderLevelRatio',
        text: `${values.reorderPercentage.trim()} %`,
        value: values.reorderPercentage.trim(),
      },
    ];

    // The server takes what is missing as everything. The place is always written because the list shows it.
    return answers
      .filter(({ parameter, value }) => takes(parameter) && (value || parameter === 'Location'))
      .map((answer) => ({ ...answer, label: labels[answer.parameter] }));
  };

  const save = async (values: ReportFormValues) => {
    setNotice(null);
    try {
      await createBatchJob({
        batchJobType: BatchJobTypeReport,
        description: texts?.name ?? reportType?.name,
        parameters: writeParameters(values.systemName, getAnswers(values)),
      });
    } catch (refusal) {
      setNotice({
        reason: getUserFacingErrorMessage(refusal, t('tryAgain', 'Try again in a moment.')),
        title: t('reportNotRequested', 'The report could not be requested'),
      });
      return;
    }
    closeWorkspaceWithSavedChanges();
    showSnackbar({
      kind: 'success',
      subtitle: t('reportRequestedHelp', 'You can download it from the list when it is ready.'),
      title: t('reportRequested', 'Report requested'),
    });
    handleMutate(`${restBaseUrl}/stockmanagement/batchjob`);
  };

  return (
    <StockForm
      buttons={
        <SaveButtons
          isSaving={isSubmitting}
          onCancel={() => closeWorkspace()}
          saveName={t('generateReport', 'Generate report')}
        />
      }
      notice={notice}
      onSubmit={handleSubmit(save)}
    >
      <FieldGrid>
        <WholeRow>
          <SelectField
            control={control}
            emptyText={t('chooseAReport', 'Choose a report')}
            helperText={texts?.help}
            label={t('report', 'Report')}
            name="systemName"
            onValueChange={applyReport}
            options={reportTypes.map((type) => ({
              label: getReportTexts(t, type.systemName)?.name ?? type.name,
              value: type.systemName,
            }))}
            rules={{ required }}
          />
        </WholeRow>
        {takes('Date') ? (
          <DateField
            control={control}
            label={labels.Date}
            maxDate={today()}
            name="date"
            rules={{ validate: (day: Date | null) => (day ? isPast(day) : required) }}
          />
        ) : null}
        {takes('StartDate') ? (
          <DateField
            control={control}
            label={labels.StartDate}
            maxDate={kind === 'expirations' ? undefined : today()}
            name="startDate"
            rules={{ deps: ['endDate'], validate: (day: Date | null) => (day ? isPast(day) : required) }}
          />
        ) : null}
        {takes('EndDate') ? (
          <DateField
            control={control}
            label={labels.EndDate}
            maxDate={kind === 'expirations' ? undefined : today()}
            name="endDate"
            rules={{
              validate: (day: Date | null, { startDate }: ReportFormValues) => {
                if (!day) {
                  return required;
                }
                return startDate && dayjs(day).isBefore(startDate, 'day')
                  ? t('endsBeforeStart', 'It cannot end before it starts')
                  : isPast(day);
              },
            }}
          />
        ) : null}
        {takes('Location') ? (
          <FieldWithDetails>
            <SelectField
              control={control}
              emptyText={t('allPlaces', 'All the places')}
              label={labels.Location}
              name="placeUuid"
              options={placeOptions}
            />
            {takes('ChildLocations') && placeUuid ? (
              <CheckboxField
                control={control}
                label={t('placesInsideToo', 'Also the places inside {{place}}', {
                  interpolation: { escapeValue: false },
                  place: placeOptions.find(({ value }) => value === placeUuid)?.label,
                })}
                name="includesInside"
              />
            ) : null}
          </FieldWithDetails>
        ) : null}
        {takes('StockItemCategory') ? (
          <SelectField
            control={control}
            emptyText={t('allCategories', 'All categories')}
            label={labels.StockItemCategory}
            name="categoryUuid"
            options={categoryOptions}
          />
        ) : null}
        {takes('StockSource') ? (
          <SelectField
            control={control}
            emptyText={t('allSources', 'All sources')}
            label={labels.StockSource}
            name="sourceUuid"
            options={sourceOptions}
          />
        ) : null}
        {takes('StockSourceDestination') ? (
          <SelectField
            control={control}
            emptyText={t('allDestinations', 'All destinations')}
            label={labels.StockSourceDestination}
            name="destinationUuid"
            options={sourceOptions}
          />
        ) : null}
        {takes('StockItem') ? (
          <ItemPicker
            helperText={forAll}
            label={labels.StockItem}
            onChange={itemField.onChange}
            ref={itemField.ref}
            value={itemField.value}
          />
        ) : null}
        {takes('Patient') ? (
          <PatientPicker
            helperText={forAll}
            label={labels.Patient}
            onChange={patientField.onChange}
            ref={patientField.ref}
            value={patientField.value}
          />
        ) : null}
        {takes('InventoryGroupBy') ? (
          <SelectField
            control={control}
            emptyText={null}
            label={labels.InventoryGroupBy}
            name="groupBy"
            options={groupOptions}
          />
        ) : null}
        {takes('Limit') ? (
          <TextField
            control={control}
            inputMode="numeric"
            label={labels.Limit}
            name="limit"
            rules={{ validate: (typed: string) => isWholeNumber(typed, 1, kind === 'history' ? 24 : 1000) }}
          />
        ) : null}
        {takes('MaxReorderLevelRatio') ? (
          <TextField
            control={control}
            helperText={t(
              'reorderPercentageHelp',
              'With 0 it only brings what has run out. With 100, also what is at its reorder level or below.',
            )}
            inputMode="numeric"
            label={labels.MaxReorderLevelRatio}
            name="reorderPercentage"
            rules={{ validate: (typed: string) => isWholeNumber(typed, 0, 500) }}
          />
        ) : null}
        {takes('MostLeastMoving') ? (
          <WholeRow>
            <ChoiceField control={control} label={labels.MostLeastMoving} name="moving" options={movingOptions} />
          </WholeRow>
        ) : null}
        {takes('Fullfillment') ? (
          <WholeRow>
            <CheckboxListField
              allText={t('allPrescriptions', 'All the prescriptions')}
              control={control}
              label={labels.Fullfillment}
              name="fulfillment"
              options={fulfillmentOptions}
              rules={{ validate: (chosen: Array<string>) => chosen.length > 0 || required }}
            />
          </WholeRow>
        ) : null}
      </FieldGrid>
    </StockForm>
  );
};

/** Asks the server for one of its reports, which is ready some time later. */
const StockReportForm: React.FC<StockFormProps> = ({ formKey, ...props }) => {
  const { error: hasFailed, isLoading, reportTypes } = useReportTypes();

  return (
    <FormLoader error={hasFailed} isLoading={isLoading}>
      <ReportEditor key={formKey} {...props} reportTypes={reportTypes} />
    </FormLoader>
  );
};

export default StockReportForm;
