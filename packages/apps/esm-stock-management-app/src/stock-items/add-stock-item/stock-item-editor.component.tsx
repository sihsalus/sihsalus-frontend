import { TextInput } from '@carbon/react';
import { getUserFacingErrorMessage, isDesktop, showSnackbar, useConfig, useLayoutType } from '@openmrs/esm-framework';
import React, { useId, useRef, useState } from 'react';
import { FormProvider, useForm, useFormContext, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { type ConfigObject } from '../../config-schema';
import { extractErrorMessagesFromResponse, TASK_STOCKMANAGEMENT_STOCKITEMS_MUTATE } from '../../constants';
import { ResourceRepresentation } from '../../core/api/api';
import { type Concept } from '../../core/api/types/concept/Concept';
import {
  CheckboxField,
  ChoiceField,
  FieldGrid,
  type FieldOption,
  SelectField,
  TextField,
  WholeRow,
  withCurrent,
} from '../../core/components/form-fields/form-fields.component';
import {
  FormLoader,
  type FormNotice,
  FormSection,
  SaveButtons,
  StockForm,
  type StockFormProps,
  usePromptBeforeClosing,
} from '../../core/components/stock-form/stock-form.component';
import { parseDecimal } from '../../core/utils/parse-decimal';
import { translateStockLocation } from '../../core/utils/translationUtils';
import { monthsAhead } from '../../stock-home/stock-summary.resource';
import {
  useConcept,
  useOptionNames,
  useStockPrivileges,
  useStockTagLocations,
} from '../../stock-lookups/stock-lookups.resource';
import { useStockSources } from '../../stock-sources/stock-sources.resource';
import { refreshStock } from '../../utils';
import { type StockItemCreatedEventDetail, stockItemCreatedEvent } from '../stock-items.events';
import { ProductField, type ProductOption } from './product-field.component';
import { getInitialValues, type ItemFormValues, type SavedItem, saveItem } from './stock-item-form.resource';
import { CodesSection, MinimumsSection, UnitsSection, useUnitOptions } from './stock-item-lines.component';

interface ProductSectionProps {
  categories: Array<FieldOption>;
  dispensingUnits: Array<FieldOption>;
  /** The product of an item never changes. */
  isRegistered: boolean;
}

const maxNoticeDays = 3650;

const ProductSection: React.FC<ProductSectionProps> = ({ categories, dispensingUnits, isRegistered }) => {
  const { t } = useTranslation();
  const nameId = useId();
  const size = isDesktop(useLayoutType()) ? 'md' : 'lg';
  const { control, getValues, setValue } = useFormContext<ItemFormValues>();
  const [hasExpiration, kind, product] = useWatch({ control, name: ['hasExpiration', 'kind', 'product'] });
  const proposedUnit = useRef('');

  /** The catalog already says that a drug comes in tablets, and then it is also handed over in them. */
  const proposeUnit = (chosen: ProductOption | null) => {
    const unitUuid = dispensingUnits.find(({ value }) => value === chosen?.dosageFormUuid)?.value ?? '';
    if (unitUuid || getValues('dispensingUnitUuid') === proposedUnit.current) {
      setValue('dispensingUnitUuid', unitUuid, { shouldValidate: Boolean(unitUuid) });
    }
    proposedUnit.current = unitUuid;
  };

  return (
    <FormSection title={t('product', 'Product')}>
      <FieldGrid>
        {isRegistered ? (
          <WholeRow>
            <TextInput
              id={nameId}
              labelText={t('product', 'Product')}
              readOnly
              size={size}
              value={product?.name ?? ''}
            />
          </WholeRow>
        ) : (
          <>
            <WholeRow>
              <ChoiceField
                control={control}
                label={t('type', 'Type')}
                name="kind"
                onValueChange={() => {
                  setValue('product', null);
                  proposeUnit(null);
                }}
                options={[
                  { label: t('drug', 'Drug'), value: 'drug' },
                  { label: t('other', 'Other'), value: 'other' },
                ]}
              />
            </WholeRow>
            <WholeRow>
              <ProductField control={control} key={kind} kind={kind} onProductChange={proposeUnit} />
            </WholeRow>
          </>
        )}
        <TextField
          control={control}
          helperText={t('commonNameHelp', 'Another name to look for it')}
          label={t('commonNameOptional', 'Common name (optional)')}
          maxLength={255}
          name="commonName"
        />
        <TextField
          control={control}
          label={t('acronymOptional', 'Acronym (optional)')}
          maxLength={255}
          name="acronym"
        />
        <SelectField
          control={control}
          helperText={t('categoryHelp', 'The reports can be filtered by it')}
          label={t('categoryOptional', 'Category (optional)')}
          name="categoryUuid"
          options={categories}
        />
        <WholeRow>
          <CheckboxField
            control={control}
            label={t('hasExpirationDate', 'It has an expiration date')}
            name="hasExpiration"
          />
        </WholeRow>
        {hasExpiration ? (
          <TextField
            control={control}
            helperText={t('expiryNoticeHelp', 'If it is empty, the summary warns {{months}} months before.', {
              months: monthsAhead,
            })}
            inputMode="numeric"
            label={t('expiryNoticeDays', 'Days of notice before it expires (optional)')}
            name="expiryNotice"
            rules={{
              validate: (typed: string) => {
                const days = typed.trim();
                return (
                  !days ||
                  (/^\d+$/.test(days) && Number(days) > 0 && Number(days) <= maxNoticeDays) ||
                  t('wholeNumberBetween', 'Type a whole number between {{min}} and {{max}}', {
                    max: maxNoticeDays,
                    min: 1,
                  })
                );
              },
            }}
          />
        ) : null}
      </FieldGrid>
    </FormSection>
  );
};

interface PurchaseSectionProps {
  getUnitName: (uuid: string) => string;
  sources: Array<FieldOption>;
}

const PurchaseSection: React.FC<PurchaseSectionProps> = ({ getUnitName, sources }) => {
  const { t } = useTranslation();
  const { control } = useFormContext<ItemFormValues>();
  const units = useUnitOptions(getUnitName);

  const validateNumber = (typed: string) =>
    !typed.trim() || parseDecimal(typed) !== null || t('priceNotValid', 'Type a number with two decimals at most');
  /** A number says nothing without its unit. */
  const validateUnit = (unitKey: string, typed: string) =>
    Boolean(unitKey) || !typed.trim() || t('chooseUnit', 'Choose the unit');

  return (
    <FormSection title={t('purchaseAndRestocking', 'Purchase and restocking')}>
      <FieldGrid>
        <WholeRow>
          <SelectField
            control={control}
            helperText={
              sources.length ? undefined : t('noSourcesYet', 'There are no sources yet. Add them on the Sources page.')
            }
            label={t('preferredSupplier', 'Preferred supplier (optional)')}
            name="supplierUuid"
            options={sources}
          />
        </WholeRow>
        <TextField
          control={control}
          inputMode="decimal"
          label={t('purchasePriceOptional', 'Purchase price (optional)')}
          name="price"
          rules={{ deps: ['priceUnitKey'], validate: validateNumber }}
        />
        <SelectField
          control={control}
          label={t('priceUnit', 'Unit of the price')}
          name="priceUnitKey"
          options={units}
          rules={{ validate: (unitKey: string, { price }: ItemFormValues) => validateUnit(unitKey, price) }}
        />
        <TextField
          control={control}
          helperText={t('reorderLevelHelp', 'When this much or less is left in total, it is time to order more')}
          inputMode="decimal"
          label={t('reorderLevelOptional', 'Reorder level (optional)')}
          name="reorderLevel"
          rules={{ deps: ['reorderLevelUnitKey'], validate: validateNumber }}
        />
        <SelectField
          control={control}
          label={t('reorderLevelUnit', 'Unit of the level')}
          name="reorderLevelUnitKey"
          options={units}
          rules={{
            validate: (unitKey: string, { reorderLevel }: ItemFormValues) => validateUnit(unitKey, reorderLevel),
          }}
        />
      </FieldGrid>
    </FormSection>
  );
};

interface StockItemEditorProps extends StockFormProps {
  /** The item to change. Without it, the form registers a new one. */
  saved?: SavedItem;
}

interface ItemEditorProps extends Omit<StockItemEditorProps, 'formKey'> {
  categories: Array<FieldOption>;
  dispensingUnits: Array<FieldOption>;
  packagingUnits: Array<FieldOption>;
  /** The places whose minimum the person can change. */
  places: Array<FieldOption>;
  sources: Array<FieldOption>;
}

const ItemEditor: React.FC<ItemEditorProps> = ({
  categories,
  closeWorkspace,
  closeWorkspaceWithSavedChanges,
  dispensingUnits,
  packagingUnits,
  places,
  promptBeforeClosing,
  saved: opened,
  sources,
}) => {
  const { t } = useTranslation();
  const getOptionName = useOptionNames();
  const [notice, setNotice] = useState<FormNotice | null>(null);
  const [saved, setSaved] = useState(opened);
  const form = useForm<ItemFormValues>({ defaultValues: getInitialValues(opened) });
  const { isDirty, isSubmitting } = form.formState;

  usePromptBeforeClosing(isDirty, promptBeforeClosing);

  const unitNames = new Map([
    ...(saved?.units ?? []).map(({ packagingUomName, packagingUomUuid = '' }): [string, string] => [
      packagingUomUuid,
      getOptionName(packagingUomName),
    ]),
    ...[...dispensingUnits, ...packagingUnits].map(({ label, value }): [string, string] => [value, label]),
  ]);
  const getUnitName = (uuid: string) => unitNames.get(uuid) ?? '';
  const getPlaceName = (uuid: string) =>
    places.find(({ value }) => value === uuid)?.label ??
    translateStockLocation(t, saved?.minimums.find(({ locationUuid }) => locationUuid === uuid)?.locationName);

  const describeRefusal = (refusal: unknown) => {
    const answer = extractErrorMessagesFromResponse(refusal).join(' ');
    if (answer.includes('already exists')) {
      return t(
        'productHadItem',
        'This product already has an item, or had one that was deleted. An administrator has to check it.',
      );
    }
    return answer.includes('no rights')
      ? t('minimumNotAllowed', 'You do not have permission to change the minimum of this place.')
      : getUserFacingErrorMessage(refusal, t('tryAgain', 'Try again in a moment.'));
  };

  const save = async (values: ItemFormValues) => {
    setNotice(null);
    const result = await saveItem(
      values,
      (placeUuid) =>
        t('minimumIn', 'Minimum in {{place}}', {
          interpolation: { escapeValue: false },
          place: getPlaceName(placeUuid),
        }),
      saved,
    );

    if (result.saved) {
      refreshStock();
      if (!saved) {
        globalThis.dispatchEvent(
          new CustomEvent<StockItemCreatedEventDetail>(stockItemCreatedEvent, {
            detail: { stockItem: result.saved.item },
          }),
        );
      }
    }

    if (result.refusal) {
      const isPartlyRegistered = !saved && result.saved;
      const notRegistered = saved
        ? t('notEverythingSaved', 'Not everything could be saved')
        : t('itemNotSaved', 'The item could not be saved');
      setNotice({
        reason: describeRefusal(result.refusal),
        title: isPartlyRegistered
          ? t('itemPartlySaved', 'The item is registered, but part of it could not be saved')
          : notRegistered,
      });
      setSaved(result.saved);
      // What is already in the server stays out of the next try.
      form.reset(result.values, { keepDefaultValues: true });
      return;
    }

    closeWorkspaceWithSavedChanges();
    showSnackbar({ kind: 'success', subtitle: values.product?.name, title: t('itemSaved', 'Item saved') });
  };

  return (
    <FormProvider {...form}>
      <StockForm
        buttons={<SaveButtons isSaving={isSubmitting} onCancel={() => closeWorkspace()} />}
        notice={notice}
        onSubmit={form.handleSubmit(save)}
      >
        <ProductSection categories={categories} dispensingUnits={dispensingUnits} isRegistered={Boolean(saved)} />
        <UnitsSection
          dispensingUnits={dispensingUnits}
          getUnitName={getUnitName}
          packagingUnits={packagingUnits}
          places={places}
          savedUnitUuid={saved?.item.dispensingUnitUuid}
        />
        <PurchaseSection getUnitName={getUnitName} sources={sources} />
        {places.length || saved?.minimums.length ? (
          <MinimumsSection getPlaceName={getPlaceName} getUnitName={getUnitName} places={places} />
        ) : null}
        {sources.length ? <CodesSection sources={sources} /> : null}
      </StockForm>
    </FormProvider>
  );
};

const toOptions = ({ answers = [] }: Concept): Array<FieldOption> =>
  answers.map(({ display, uuid }) => ({ label: display, value: uuid }));

/** Registers an item with everything that is known about it, or changes it. */
export const StockItemEditor: React.FC<StockItemEditorProps> = ({ formKey, saved, ...props }) => {
  const { t } = useTranslation();
  const getOptionName = useOptionNames();
  const { dispensingUnitsUUID, packingUnitsUUID, stockItemCategoryUUID } = useConfig<ConfigObject>();
  const categories = useConcept(stockItemCategoryUUID);
  const dispensingUnits = useConcept(dispensingUnitsUUID);
  const packagingUnits = useConcept(packingUnitsUUID);
  const places = useStockTagLocations();
  const { privileges = [], ...ownScopes } = useStockPrivileges();
  const sources = useStockSources({ v: ResourceRepresentation.Default });
  const needed = [categories, dispensingUnits, packagingUnits, places, ownScopes, sources];
  const item = saved?.item;

  return (
    <FormLoader error={needed.find(({ error }) => error)?.error} isLoading={needed.some(({ isLoading }) => isLoading)}>
      <ItemEditor
        key={formKey}
        {...props}
        categories={withCurrent(toOptions(categories.items), item?.categoryName ?? '', item?.categoryUuid)}
        dispensingUnits={withCurrent(
          toOptions(dispensingUnits.items),
          getOptionName(item?.dispensingUnitName),
          item?.dispensingUnitUuid,
        )}
        packagingUnits={toOptions(packagingUnits.items)}
        places={places.stockLocations
          .filter(({ id }) =>
            privileges.some(
              ({ locationUuid, privilege }) =>
                locationUuid === id && privilege === TASK_STOCKMANAGEMENT_STOCKITEMS_MUTATE,
            ),
          )
          .map(({ id, name }) => ({ label: translateStockLocation(t, name), value: id }))}
        saved={saved}
        sources={(saved?.codes ?? []).reduce(
          (options, { stockSourceName = '', stockSourceUuid }) =>
            withCurrent(options, stockSourceName, stockSourceUuid),
          withCurrent(
            (sources.items.results ?? []).map(({ name, uuid }) => ({ label: name, value: uuid })),
            item?.preferredVendorName ?? '',
            item?.preferredVendorUuid,
          ),
        )}
      />
    </FormLoader>
  );
};
