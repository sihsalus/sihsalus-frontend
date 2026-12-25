import { TextInput } from '@carbon/react';
import { isDesktop, useLayoutType } from '@openmrs/esm-framework';
import React, { useId } from 'react';
import { useFieldArray, useFormContext, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import {
  FieldGrid,
  type FieldOption,
  SelectField,
  TextField,
} from '../../core/components/form-fields/form-fields.component';
import { FormLines, LineText } from '../../core/components/form-lines/form-lines.component';
import { FormSection } from '../../core/components/stock-form/stock-form.component';
import { formatQuantity, formatUnit } from '../../core/utils/format-quantity';
import { parseDecimal } from '../../core/utils/parse-decimal';
import { createPackage, type ItemFormValues, type MinimumLine, singleUnit } from './stock-item-form.resource';

type GetName = (uuid: string) => string;

/** The server only lets each person change the minimums of their places. */
const isFromOthers = ({ placeUuid, uuid }: MinimumLine, places: Array<FieldOption>) =>
  Boolean(uuid) && !places.some(({ value }) => value === placeUuid);

/** The units in which something can be said of the item: the single one and every package that is already complete. */
export function useUnitOptions(getUnitName: GetName): Array<FieldOption> {
  const { control } = useFormContext<ItemFormValues>();
  const [dispensingUnitUuid, packages] = useWatch({ control, name: ['dispensingUnitUuid', 'packages'] });

  return [
    ...(dispensingUnitUuid ? [{ label: getUnitName(dispensingUnitUuid), value: singleUnit }] : []),
    ...packages.flatMap(({ key, size, unitUuid }) => {
      const units = parseDecimal(size);
      return unitUuid && units ? [{ label: formatUnit(getUnitName(unitUuid), units), value: key }] : [];
    }),
  ];
}

interface UnitsSectionProps {
  dispensingUnits: Array<FieldOption>;
  getUnitName: GetName;
  packagingUnits: Array<FieldOption>;
  /** The places whose minimum the person can change. */
  places: Array<FieldOption>;
  /** The unit in which the server counts the item now. */
  savedUnitUuid?: string | null;
}

/** How the item is counted, and the packages in which it comes. */
export const UnitsSection: React.FC<UnitsSectionProps> = ({
  dispensingUnits,
  getUnitName,
  packagingUnits,
  places,
  savedUnitUuid,
}) => {
  const { t } = useTranslation();
  const { control, getValues, setValue } = useFormContext<ItemFormValues>();
  const { append, fields, remove } = useFieldArray({ control, name: 'packages' });
  const [dispensingUnitUuid, minimums, packages] = useWatch({
    control,
    name: ['dispensingUnitUuid', 'minimums', 'packages'],
  });
  const units = useUnitOptions(getUnitName);
  const unit = getUnitName(dispensingUnitUuid);
  const required = t('required', 'Required');

  const getPackageName = (index: number) => {
    const { size = '', unitUuid = '' } = packages[index] ?? {};
    return formatUnit(getUnitName(unitUuid), parseDecimal(size)) || t('package', 'Package');
  };

  /** Somebody else said how much there has to be in this package, and only they can say it in another one. */
  const isInUse = (index: number) =>
    minimums.some((minimum) => isFromOthers(minimum, places) && minimum.unitKey === packages[index]?.key);

  /** Whatever was said in a package has to be said again once it is gone. */
  const removePackage = (index: number) => {
    const { key } = getValues(`packages.${index}`);
    remove(index);
    for (const name of ['priceUnitKey', 'reorderLevelUnitKey', 'usualUnitKey'] as const) {
      if (getValues(name) === key) {
        setValue(name, '');
      }
    }
    getValues('minimums').forEach(({ unitKey }, position) => {
      if (unitKey === key) {
        setValue(`minimums.${position}.unitKey`, '');
      }
    });
  };

  return (
    <FormSection
      description={
        fields.some(({ uuid }) => uuid)
          ? t(
              'packageSizeHelp',
              'The size of a saved package does not change, because what was already counted with it would change too. Remove it and add another one.',
            )
          : t('packagesHelp', 'Add the boxes, blister packs or bottles in which it comes.')
      }
      title={t('unitsAndPackages', 'Units and packages')}
    >
      <FieldGrid>
        <SelectField
          control={control}
          helperText={
            savedUnitUuid && dispensingUnitUuid !== savedUnitUuid
              ? t('unitRenamed', 'What is already registered will count the same, now with this name.')
              : t(
                  'dispensingUnitHelp',
                  'The smallest one that is handed over, such as a tablet. All the stock is counted in it.',
                )
          }
          label={t('dispensingUnit', 'Dispensing unit')}
          name="dispensingUnitUuid"
          options={dispensingUnits}
          rules={{ required }}
        />
      </FieldGrid>
      <FormLines
        addText={t('addPackage', 'Add a package')}
        getName={getPackageName}
        isFixed={isInUse}
        lines={fields}
        onAdd={() => append(createPackage())}
        onRemove={removePackage}
        renderLine={(line, index) =>
          line.uuid ? (
            <LineText>
              {[
                getPackageName(index),
                isInUse(index) ? t('packageInUse', 'Used in the minimum of a place that is not yours') : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </LineText>
          ) : (
            <FieldGrid size="short">
              <SelectField
                control={control}
                label={t('package', 'Package')}
                name={`packages.${index}.unitUuid`}
                options={packagingUnits}
                rules={{ deps: [`packages.${index}.size`], required }}
              />
              <TextField
                control={control}
                inputMode="decimal"
                label={
                  unit
                    ? t('packageSizeIn', 'How many it holds ({{unit}})', {
                        interpolation: { escapeValue: false },
                        unit,
                      })
                    : t('packageSize', 'How many it holds')
                }
                name={`packages.${index}.size`}
                rules={{
                  validate: (typed: string, values: ItemFormValues) => {
                    const size = parseDecimal(typed);
                    if (!size) {
                      return typed.trim()
                        ? t('quantityNotValid', 'Type a number greater than 0, with two decimals at most')
                        : required;
                    }
                    const { unitUuid } = values.packages[index];
                    const isRepeated =
                      (unitUuid === values.dispensingUnitUuid && size === 1) ||
                      values.packages.some(
                        (other, position) =>
                          position !== index && other.unitUuid === unitUuid && parseDecimal(other.size) === size,
                      );
                    return !(unitUuid && isRepeated) || t('packageRepeated', 'This package is already in the list');
                  },
                }}
              />
            </FieldGrid>
          )
        }
      />
      {units.length > 1 ? (
        <FieldGrid>
          <SelectField
            control={control}
            helperText={t('usualPackageHelp', 'Proposed in every operation')}
            label={t('usualPackageOptional', 'Usual package (optional)')}
            name="usualUnitKey"
            options={units}
          />
        </FieldGrid>
      ) : null}
    </FormSection>
  );
};

interface MinimumsSectionProps {
  getPlaceName: GetName;
  getUnitName: GetName;
  /** The places whose minimum the person can change. */
  places: Array<FieldOption>;
}

/** How much of the item there has to be in each place. */
export const MinimumsSection: React.FC<MinimumsSectionProps> = ({ getPlaceName, getUnitName, places }) => {
  const { t } = useTranslation();
  const placeId = useId();
  const size = isDesktop(useLayoutType()) ? 'md' : 'lg';
  const { control, getValues } = useFormContext<ItemFormValues>();
  const { append, fields, remove } = useFieldArray({ control, name: 'minimums' });
  const minimums = useWatch({ control, name: 'minimums' });
  const units = useUnitOptions(getUnitName);
  const required = t('required', 'Required');

  const getPlaceUuid = (index: number) => minimums[index]?.placeUuid ?? '';
  const isFixed = (index: number) => Boolean(fields[index]) && isFromOthers(fields[index], places);
  const canAdd = fields.filter((line) => !isFromOthers(line, places)).length < places.length;

  return (
    <FormSection
      description={t('minimumsHelp', 'How much there has to be in each place. The Stock tab says where there is less.')}
      title={t('minimumPerPlace', 'Minimum in each place')}
    >
      <FormLines
        addText={t('addMinimum', 'Add a minimum')}
        getName={(index) => getPlaceName(getPlaceUuid(index)) || t('minimum', 'Minimum')}
        isFixed={isFixed}
        lines={fields}
        onAdd={
          canAdd
            ? () =>
                append({
                  placeUuid: places.length === 1 ? places[0].value : '',
                  quantity: '',
                  unitKey: getValues('usualUnitKey') || (units.length === 1 ? units[0].value : ''),
                })
            : undefined
        }
        onRemove={remove}
        renderLine={(line, index) =>
          isFixed(index) ? (
            <LineText>
              {[
                getPlaceName(line.placeUuid),
                formatQuantity(
                  parseDecimal(line.quantity) ?? 0,
                  units.find(({ value }) => value === minimums[index]?.unitKey)?.label,
                ),
              ].join(': ')}
            </LineText>
          ) : (
            <FieldGrid size="short">
              {line.uuid ? (
                <TextInput
                  id={`${placeId}-${line.id}`}
                  labelText={t('stockPlace', 'Place')}
                  readOnly
                  size={size}
                  value={getPlaceName(line.placeUuid)}
                />
              ) : (
                <SelectField
                  control={control}
                  label={t('stockPlace', 'Place')}
                  name={`minimums.${index}.placeUuid`}
                  options={places.filter(
                    ({ value }) =>
                      !minimums.some(({ placeUuid }, position) => position !== index && placeUuid === value),
                  )}
                  rules={{ required }}
                />
              )}
              <TextField
                control={control}
                inputMode="decimal"
                label={t('minimum', 'Minimum')}
                name={`minimums.${index}.quantity`}
                rules={{
                  validate: (typed: string) => {
                    if (!typed.trim()) {
                      return required;
                    }
                    return (
                      Boolean(parseDecimal(typed)) ||
                      t('quantityNotValid', 'Type a number greater than 0, with two decimals at most')
                    );
                  },
                }}
              />
              <SelectField
                control={control}
                label={t('unit', 'Unit')}
                name={`minimums.${index}.unitKey`}
                options={units}
                rules={{ required }}
              />
            </FieldGrid>
          )
        }
      />
    </FormSection>
  );
};

/** How each supplier calls the item. */
export const CodesSection: React.FC<{ sources: Array<FieldOption> }> = ({ sources }) => {
  const { t } = useTranslation();
  const { control } = useFormContext<ItemFormValues>();
  const { append, fields, remove } = useFieldArray({ control, name: 'codes' });
  const codes = useWatch({ control, name: 'codes' });
  const required = t('required', 'Required');

  return (
    <FormSection
      description={t('supplierCodesHelp', 'How each supplier identifies this item.')}
      title={t('supplierCodes', 'Supplier codes')}
    >
      <FormLines
        addText={t('addCode', 'Add a code')}
        getName={(index) => codes[index]?.code || t('code', 'Code')}
        lines={fields}
        onAdd={() => append({ code: '', sourceUuid: sources.length === 1 ? sources[0].value : '' })}
        onRemove={remove}
        renderLine={(_line, index) => (
          <FieldGrid size="short">
            <SelectField
              control={control}
              label={t('supplier', 'Supplier')}
              name={`codes.${index}.sourceUuid`}
              options={sources}
              rules={{ required }}
            />
            <TextField
              control={control}
              label={t('code', 'Code')}
              maxLength={255}
              name={`codes.${index}.code`}
              rules={{ validate: (code: string) => Boolean(code.trim()) || required }}
            />
          </FieldGrid>
        )}
      />
    </FormSection>
  );
};
