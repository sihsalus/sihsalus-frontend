import { type FetchResponse, openmrsFetch, restBaseUrl } from '@openmrs/esm-framework';
import React, { useMemo } from 'react';
import { type Control, useController, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import useSWR from 'swr';
import { type PageableResult } from '../../core/api/types/PageableResult';
import {
  type PickerOption,
  SearchPicker,
  usePickerSearch,
} from '../../core/components/search-picker/search-picker.component';
import { type ItemFormValues, isInInventory, type ProductKind } from './stock-item-form.resource';

interface FoundProduct {
  conceptClass?: { display?: string } | null;
  display: string;
  dosageForm?: { display?: string; uuid: string } | null;
  uuid: string;
}

export interface ProductOption extends PickerOption {
  /** The concept of the form in which a drug comes, such as a tablet. */
  dosageFormUuid?: string;
}

const productUrls: Record<ProductKind, string> = {
  drug: `${restBaseUrl}/drug?v=custom:(uuid,display,dosageForm:(uuid,display))`,
  other: `${restBaseUrl}/concept?v=custom:(uuid,display,conceptClass:(display))`,
};

const noProducts: Array<FoundProduct> = [];

interface ProductFieldProps {
  control: Control<ItemFormValues>;
  kind: ProductKind;
  onProductChange: (product: ProductOption | null) => void;
}

/** What a new item is about: a drug of the catalog, or a concept for everything else. Each one has a single item. */
export const ProductField: React.FC<ProductFieldProps> = ({ control, kind, onProductChange }) => {
  const { t } = useTranslation();
  const product = useWatch({ control, name: 'product' });
  const { data: isTaken } = useSWR(product ? ['stock-item-of', kind, product.uuid] : null, () =>
    isInInventory(kind, product.uuid),
  );
  const takenText = t('alreadyInInventory', 'It is already in the inventory. Open it from the list to change it.');
  const { field, fieldState } = useController({
    control,
    name: 'product',
    rules: {
      validate: (chosen: PickerOption | null) => {
        if (!chosen) {
          return t('required', 'Required');
        }
        return !(isTaken && chosen.uuid === product?.uuid) || takenText;
      },
    },
  });

  const { onSearch, search } = usePickerSearch(product);
  const {
    data,
    error: searchFailed,
    isLoading,
  } = useSWR<FetchResponse<PageableResult<FoundProduct>>, Error>(
    search ? `${productUrls[kind]}&limit=20&q=${encodeURIComponent(search)}` : null,
    openmrsFetch,
    { keepPreviousData: true },
  );
  const found = (search && data?.data?.results) || noProducts;
  const options = useMemo(
    (): Array<ProductOption> =>
      found.map(({ conceptClass, display, dosageForm, uuid }) => ({
        detail: (dosageForm ?? conceptClass)?.display,
        dosageFormUuid: dosageForm?.uuid,
        name: display,
        uuid,
      })),
    [found],
  );

  const getWarning = () => {
    if (searchFailed) {
      return t('optionsNotLoaded', 'The options could not be loaded.');
    }
    return search && !isLoading && !found.length
      ? t('productNotFound', 'Nothing in the catalog has that name.')
      : undefined;
  };

  return (
    <SearchPicker<ProductOption>
      invalidText={fieldState.error?.message ?? (isTaken ? takenText : undefined)}
      label={t('product', 'Product')}
      onChange={(chosen) => {
        field.onChange(chosen);
        onProductChange(chosen);
      }}
      onSearch={onSearch}
      options={options}
      ref={field.ref}
      value={field.value}
      warnText={getWarning()}
    />
  );
};
