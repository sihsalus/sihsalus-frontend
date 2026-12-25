import { Button } from '@carbon/react';
import { TrashCan } from '@carbon/react/icons';
import { getLocale } from '@openmrs/esm-framework';
import dayjs from 'dayjs';
import React, { useEffect, useId, useRef } from 'react';
import { useFormContext, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { today } from '../../constants';
import { OperationType, type StockOperationType } from '../../core/api/types/stockOperation/StockOperationType';
import { DateField, SelectField, TextField } from '../../core/components/form-fields/form-fields.component';
import { formatExpiration, isExpired } from '../../core/utils/expiration';
import { formatQuantity } from '../../core/utils/format-quantity';
import { parseDecimal } from '../../core/utils/parse-decimal';
import { useOptionNames } from '../../stock-lookups/stock-lookups.resource';
import {
  type BatchInPlace,
  type OperationFormValues,
  type OperationLine,
  type OperationRules,
  useBatchesInPlace,
} from './stock-operation-form.resource';
import styles from './stock-operation-form.scss';

const isSameDay = (first: Date | null, second: Date | null) =>
  first && second ? dayjs(first).isSame(second, 'day') : !first && !second;

interface OperationItemLineProps {
  index: number;
  /** The line as it was when it was added or read. What is typed later is in the form. */
  line: OperationLine;
  onRemove: () => void;
  operationType: StockOperationType;
  rules: OperationRules;
}

/** An item of the operation: which batch, how many and in which unit. */
export const OperationItemLine: React.FC<OperationItemLineProps> = ({
  index,
  line,
  onRemove,
  operationType,
  rules,
}) => {
  const { t } = useTranslation();
  const getOptionName = useOptionNames();
  const nameId = useId();
  const { control, setValue } = useFormContext<OperationFormValues>();
  const placeUuid = useWatch({ control, name: 'sourceUuid' });
  const { movement, quantity, stockBatchUuid, unitUuid } = useWatch({ control, name: `lines.${index}` }) ?? line;
  const { requested, savedBatch } = line;
  const isAdjustment = rules.isNegativeQuantityAllowed;
  const isCount = operationType.operationType === OperationType.STOCK_TAKE_OPERATION_TYPE;
  const includesEmpty = isAdjustment || isCount;
  const required = t('required', 'Required');

  const getFactor = (uuid?: string) => Number(line.packagingUnits.find((unit) => unit.uuid === uuid)?.factor) || 1;
  const getUnits = (batch: BatchInPlace) => batch.quantity * batch.factor;

  const { batches, hasFailed, isLoading } = useBatchesInPlace({
    allowsExpired: rules.allowExpiredBatchNumbers,
    includesEmpty,
    placeUuid,
    stockItemUuid: rules.requiresBatchUuid ? line.stockItemUuid : null,
  });
  const batch = batches.find(({ uuid }) => uuid === stockBatchUuid);

  // The only batch of the place is chosen by itself, and what a requisition asked for leaves from the first batch to
  // expire that has enough. A count or an adjustment is about a batch that somebody has to look for.
  const requestedUnits = requested ? requested.quantity * getFactor(requested.unitUuid) : 0;
  const suggestedBatch = includesEmpty
    ? undefined
    : requested
      ? (batches.find((candidate) => getUnits(candidate) >= requestedUnits) ?? batches[0])
      : batches.length === 1
        ? batches[0]
        : undefined;
  const suggestedFor = useRef(savedBatch ? placeUuid : '');

  useEffect(() => {
    if (suggestedBatch && suggestedFor.current !== placeUuid) {
      suggestedFor.current = placeUuid;
      setValue(`lines.${index}.stockBatchUuid`, suggestedBatch.uuid);
    }
  }, [index, placeUuid, setValue, suggestedBatch]);

  const describeBatch = ({ batchNo, expiration, quantity: inPlace, unitName }: Partial<BatchInPlace>) => {
    const date = formatExpiration(expiration);
    return [
      batchNo,
      date &&
        (isExpired(expiration)
          ? t('expiredOn', 'Expired on {{date}}', { date })
          : t('expiresOn', 'Expires on {{date}}', { date })),
      inPlace === undefined
        ? null
        : inPlace > 0
          ? formatQuantity(inPlace, getOptionName(unitName))
          : t('noneInPlace', 'none in this place'),
    ]
      .filter(Boolean)
      .join(' · ');
  };

  const batchOptions = [
    ...batches,
    ...(savedBatch && !batches.some(({ uuid }) => uuid === savedBatch.uuid) ? [savedBatch] : []),
  ].map((option) => ({ label: describeBatch(option), value: option.uuid }));

  const getBatchPrompt = () => {
    if (!placeUuid) {
      return t('choosePlaceFirst', 'Choose the place first');
    }
    if (isLoading) {
      return t('loading', 'Loading');
    }
    if (hasFailed) {
      return t('batchesNotLoaded', 'The batches could not be loaded');
    }
    return batchOptions.length
      ? t('chooseBatch', 'Choose the batch')
      : t('noBatchInPlace', 'There is none in this place');
  };

  const takesFromBatch = isAdjustment ? movement === 'decrease' : !isCount;
  const typedUnits = (parseDecimal(quantity) ?? 0) * getFactor(unitUuid);
  // The server rounds what is left of a batch to five decimals.
  const exceedsBatch = Boolean(takesFromBatch && batch && typedUnits - getUnits(batch) > batch.factor / 1e5);

  const describeStock = () => {
    if (!batch) {
      return undefined;
    }
    return batch.quantity > 0
      ? t('batchHasOnly', 'This batch has {{quantity}}', {
          quantity: formatQuantity(batch.quantity, getOptionName(batch.unitName)),
          interpolation: { escapeValue: false },
        })
      : t('noBatchInPlace', 'There is none in this place');
  };

  return (
    <li>
      <fieldset aria-labelledby={nameId} className={styles.line}>
        <div className={styles.lineHeader}>
          <div className={styles.lineName}>
            <p id={nameId}>{line.name}</p>
            {line.commonName && line.commonName !== line.name ? <small>{line.commonName}</small> : null}
            {requested ? (
              <small>
                {t('requestedQuantity', 'Requested: {{quantity}}', {
                  quantity: formatQuantity(requested.quantity, getOptionName(requested.unitName)),
                  interpolation: { escapeValue: false },
                })}
              </small>
            ) : null}
          </div>
          <Button
            aria-label={t('removeNamed', 'Remove {{name}}', { name: line.name, interpolation: { escapeValue: false } })}
            kind="ghost"
            onClick={onRemove}
            renderIcon={TrashCan}
            size="md"
          >
            {t('remove', 'Remove')}
          </Button>
        </div>
        {rules.requiresBatchUuid ? (
          <SelectField
            control={control}
            emptyText={getBatchPrompt()}
            label={t('batchToMove', 'Batch')}
            name={`lines.${index}.stockBatchUuid`}
            options={batchOptions}
            rules={{ required }}
          />
        ) : null}
        {rules.requiresActualBatchInfo ? (
          <div className={styles.fields}>
            <TextField
              control={control}
              label={t('batchNo', 'Batch number')}
              maxLength={50}
              name={`lines.${index}.batchNo`}
              rules={{
                deps: [`lines.${index}.expiration`],
                validate: (batchNo: string) => Boolean(batchNo.trim()) || required,
              }}
            />
            {line.hasExpiration ? (
              <DateField
                control={control}
                label={t('expiration', 'Expiration date')}
                minDate={dayjs(today()).add(1, 'day').toDate()}
                name={`lines.${index}.expiration`}
                rules={{
                  validate: (expiration: Date | null, { lines }: OperationFormValues) => {
                    if (!expiration) {
                      return required;
                    }
                    if (isExpired(expiration)) {
                      return t('alreadyExpired', 'The date must be after today');
                    }
                    // The server would join them in one batch, with only one of the dates.
                    const isRepeated = lines.some(
                      (other, position) =>
                        position !== index &&
                        other.stockItemUuid === line.stockItemUuid &&
                        other.batchNo.trim() === lines[index].batchNo.trim() &&
                        !isSameDay(other.expiration, expiration),
                    );
                    return isRepeated
                      ? t('batchWithTwoDates', 'This batch is in the list with another expiration date')
                      : true;
                  },
                }}
              />
            ) : null}
          </div>
        ) : null}
        <div className={styles.shortFields}>
          {isAdjustment ? (
            <SelectField
              control={control}
              label={t('movement', 'Movement')}
              name={`lines.${index}.movement`}
              options={[
                { label: t('increase', 'Add to the stock'), value: 'increase' },
                { label: t('decrease', 'Take from the stock'), value: 'decrease' },
              ]}
              rules={{ required }}
            />
          ) : null}
          <TextField
            control={control}
            helperText={
              isCount ? t('emptyCountHelp', 'If there is none left, register an adjustment instead.') : describeStock()
            }
            inputMode="decimal"
            label={isCount ? t('countedQuantity', 'Counted quantity') : t('quantity', 'Quantity')}
            name={`lines.${index}.quantity`}
            rules={{
              deps: [`lines.${index}.unitUuid`],
              validate: (typed: string) => {
                if (!typed.trim()) {
                  return rules.isQuantityOptional || required;
                }
                return (
                  Boolean(parseDecimal(typed)) ||
                  t('quantityNotValid', 'Type a number greater than 0, with two decimals at most')
                );
              },
            }}
            warn={exceedsBatch}
            warnText={describeStock()}
          />
          <SelectField
            control={control}
            label={t('packagingUnit', 'Packaging Unit')}
            name={`lines.${index}.unitUuid`}
            options={line.packagingUnits.map(({ packagingUomName, uuid }) => ({
              label: [
                getOptionName(packagingUomName),
                getFactor(uuid) > 1 ? getFactor(uuid).toLocaleString(getLocale()) : null,
              ]
                .filter(Boolean)
                .join(' × '),
              value: uuid,
            }))}
            rules={{
              validate: (uuid: string, { lines }: OperationFormValues) =>
                Boolean(uuid) || (rules.isQuantityOptional && !lines[index].quantity.trim()) || required,
            }}
          />
          {rules.canCaptureQuantityPrice ? (
            <TextField
              control={control}
              helperText={t('purchasePriceHelp', 'For each packaging unit')}
              inputMode="decimal"
              label={t('purchasePrice', 'Purchase price')}
              name={`lines.${index}.purchasePrice`}
              rules={{
                validate: (price: string) =>
                  !price.trim() ||
                  parseDecimal(price) !== null ||
                  t('priceNotValid', 'Type a number with two decimals at most'),
              }}
            />
          ) : null}
        </div>
      </fieldset>
    </li>
  );
};
