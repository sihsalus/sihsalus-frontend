import { RadioButton, RadioButtonGroup } from '@carbon/react';
import { useConfig } from '@openmrs/esm-framework';
import dayjs from 'dayjs';
import React, { useId } from 'react';
import { useController, useFormContext } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { type ConfigObject } from '../../config-schema';
import { today } from '../../constants';
import { type LocationType, LocationTypeLocation } from '../../core/api/types/stockOperation/LocationType';
import { type StockOperationDTO } from '../../core/api/types/stockOperation/StockOperationDTO';
import { OperationType, type StockOperationType } from '../../core/api/types/stockOperation/StockOperationType';
import {
  DateField,
  type FieldOption,
  SelectField,
  TextAreaField,
  TextField,
} from '../../core/components/form-fields/form-fields.component';
import {
  otherPersonUuid,
  type PersonOption,
  UserPicker,
} from '../../core/components/user-picker/user-picker.component';
import { translateStockLocation } from '../../core/utils/translationUtils';
import { useConcept, useOptionNames } from '../../stock-lookups/stock-lookups.resource';
import { type OperationFormValues, type OperationPlaces, type OperationRules } from './stock-operation-form.resource';
import styles from './stock-operation-form.scss';

/** What the operation already has must be seen in its list, even if it can no longer be chosen. */
const withCurrent = (options: Array<FieldOption>, label: string, value?: string | null) =>
  value && !options.some((option) => option.value === value) ? [...options, { label, value }] : options;

function ResponsiblePersonField() {
  const { t } = useTranslation();
  const { control } = useFormContext<OperationFormValues>();
  const { field, fieldState } = useController({
    control,
    name: 'responsiblePerson',
    rules: { validate: (person: PersonOption | null) => Boolean(person) || t('required', 'Required') },
  });
  const label = t('responsiblePerson', 'Responsible Person');

  return (
    <>
      <UserPicker
        invalidText={fieldState.error?.message}
        label={label}
        onChange={field.onChange}
        ref={field.ref}
        value={field.value}
        withOtherPerson
      />
      {field.value?.uuid === otherPersonUuid ? (
        <TextField
          control={control}
          label={t('responsiblePersonName', 'Name of the responsible person')}
          maxLength={150}
          name="responsiblePersonOther"
          rules={{ validate: (name: string) => Boolean(name.trim()) || t('required', 'Required') }}
        />
      ) : null}
    </>
  );
}

function ReasonField({
  operation,
  operationType,
}: {
  operation?: StockOperationDTO;
  operationType: StockOperationType;
}) {
  const { t } = useTranslation();
  const { control } = useFormContext<OperationFormValues>();
  const { stockAdjustmentReasonUUID, stockTakeReasonUUID } = useConfig<ConfigObject>();
  const isCount = operationType.operationType === OperationType.STOCK_TAKE_OPERATION_TYPE;
  const { error: hasFailed, isLoading, items } = useConcept(isCount ? stockTakeReasonUUID : stockAdjustmentReasonUUID);
  const getOptionName = useOptionNames();
  const reasons = (items.answers ?? []).map(({ display, uuid }) => ({ label: display, value: uuid }));

  return (
    <SelectField
      control={control}
      emptyText={isLoading ? t('loading', 'Loading') : undefined}
      helperText={hasFailed ? t('optionsNotLoaded', 'The options could not be loaded.') : undefined}
      label={t('reason', 'Reason')}
      name="reasonUuid"
      options={withCurrent(reasons, getOptionName(operation?.reasonName), operation?.reasonUuid)}
      rules={{ required: t('required', 'Required') }}
    />
  );
}

interface OperationDetailsSectionProps {
  operation?: StockOperationDTO;
  operationType: StockOperationType;
  places: OperationPlaces;
  requisition?: StockOperationDTO;
  rules: OperationRules;
}

/** When the operation was made, between which places, who answers for it and why. */
export const OperationDetailsSection: React.FC<OperationDetailsSectionProps> = ({
  operation,
  operationType,
  places,
  requisition,
  rules,
}) => {
  const { t } = useTranslation();
  const titleId = useId();
  const { control, getValues, setValue } = useFormContext<OperationFormValues>();
  const { destinationType, hasDestination, hasSource, sourceType } = operationType;
  const isRequisition = operationType.operationType === OperationType.REQUISITION_OPERATION_TYPE;
  // An issue goes the opposite way of its requisition.
  const source = operation
    ? { name: operation.sourceName, uuid: operation.sourceUuid }
    : { name: requisition?.destinationName, uuid: requisition?.destinationUuid };
  const destination = operation
    ? { name: operation.destinationName, uuid: operation.destinationUuid }
    : { name: requisition?.sourceName, uuid: requisition?.sourceUuid };
  const sources = withCurrent(places.sources, translateStockLocation(t, source.name), source.uuid);
  const destinations = withCurrent(places.destinations, translateStockLocation(t, destination.name), destination.uuid);

  const getLabels = () => {
    if (isRequisition) {
      return {
        destination: t('supplyingPlace', 'Place that attends the request'),
        source: t('requestingPlace', 'Place that makes the request'),
      };
    }
    return hasSource && hasDestination
      ? { destination: t('operationDestination', 'Goes to'), source: t('operationSource', 'Comes from') }
      : { destination: t('stockPlace', 'Place'), source: t('stockPlace', 'Place') };
  };
  const labels = getLabels();

  const explainEmptyList = (options: Array<FieldOption>, type: LocationType) => {
    if (options.length) {
      return undefined;
    }
    return type === LocationTypeLocation
      ? t('noPlaceForOperation', 'You have no place assigned for this type of operation.')
      : t('noSourcesYet', 'There are no sources yet. Add them on the Sources page.');
  };

  const clearBatches = () => {
    if (rules.requiresBatchUuid) {
      getValues('lines').forEach((_line, index) => {
        setValue(`lines.${index}.stockBatchUuid`, '');
      });
    }
  };

  return (
    <section aria-labelledby={titleId} className={styles.section}>
      <h3 className={styles.sectionTitle} id={titleId}>
        {t('operationDetails', 'Operation details')}
      </h3>
      <div className={styles.fields}>
        <DateField
          control={control}
          label={t('operationDate', 'Operation date')}
          maxDate={today()}
          name="operationDate"
          rules={{
            validate: (date: Date | null) => {
              if (!date) {
                return t('required', 'Required');
              }
              return !dayjs(date).isAfter(dayjs()) || t('dateAfterToday', 'The date cannot be after today');
            },
          }}
        />
        {hasSource ? (
          <SelectField
            control={control}
            helperText={explainEmptyList(sources, sourceType)}
            label={labels.source}
            name="sourceUuid"
            onValueChange={clearBatches}
            options={sources}
            rules={{ deps: ['destinationUuid'], required: t('required', 'Required') }}
          />
        ) : null}
        {hasDestination ? (
          <SelectField
            control={control}
            helperText={explainEmptyList(destinations, destinationType)}
            label={labels.destination}
            name="destinationUuid"
            options={destinations}
            rules={{
              required: t('required', 'Required'),
              validate: (uuid: string, { sourceUuid }: OperationFormValues) =>
                !hasSource || uuid !== sourceUuid || t('sameDestination', 'Choose a place other than the first one'),
            }}
          />
        ) : null}
        {rules.requiresStockAdjustmentReason ? (
          <ReasonField operation={operation} operationType={operationType} />
        ) : null}
        <ResponsiblePersonField />
        <div className={styles.wholeRow}>
          <TextAreaField control={control} label={t('remarks', 'Remarks')} maxCount={255} name="remarks" />
        </div>
      </div>
    </section>
  );
};

/** What happens with the operation once it is written: somebody else reviews it, or it goes on right away. */
export const OperationFinishField: React.FC<{ operationType: StockOperationType; rules: OperationRules }> = ({
  operationType,
  rules,
}) => {
  const { t } = useTranslation();
  const { control } = useFormContext<OperationFormValues>();
  const { field } = useController({ control, name: 'finish' });
  const isRequisition = operationType.operationType === OperationType.REQUISITION_OPERATION_TYPE;

  const getExplanation = () => {
    if (field.value === 'review') {
      return isRequisition
        ? t('reviewRequisitionHelp', 'The other place can attend the request once it is approved.')
        : t('reviewHelp', 'The stock changes when the operation is approved.');
    }
    if (isRequisition) {
      return t('requisitionNowHelp', 'The other place can attend the request right away.');
    }
    return rules.requiresDispatchAcknowledgement
      ? t('dispatchNowHelp', 'The stock leaves right away. The other place confirms when it arrives.')
      : t('completeNowHelp', 'The stock changes right away.');
  };

  return (
    <RadioButtonGroup
      className={styles.finish}
      helperText={getExplanation()}
      legendText={t('whenFinished', 'When you finish')}
      name={field.name}
      onChange={field.onChange}
      orientation="vertical"
      valueSelected={field.value}
    >
      <RadioButton labelText={t('sendToReview', 'Send to review')} ref={field.ref} value="review" />
      <RadioButton
        labelText={
          rules.requiresDispatchAcknowledgement ? t('dispatchNow', 'Dispatch now') : t('completeNow', 'Complete now')
        }
        value="now"
      />
    </RadioButtonGroup>
  );
};
