import { type FetchResponse, openmrsFetch, restBaseUrl } from '@openmrs/esm-framework';
import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import useSWR from 'swr';
import { type PageableResult } from '../../core/api/types/PageableResult';
import {
  type PickerOption,
  type PickerProps,
  SearchPicker,
  usePickerSearch,
} from '../../core/components/search-picker/search-picker.component';
import { inOneLine } from '../../core/utils/one-line';
import { getItemName } from '../../stock-items/stock-item.utils';
import { useItemSearch } from '../../stock-items/stock-items.resource';

export const ItemPicker = React.forwardRef<HTMLInputElement, PickerProps>(function ItemPicker(pickerProps, ref) {
  const { t } = useTranslation();
  const { onSearch, search } = usePickerSearch(pickerProps.value);
  const { hasFailed, items } = useItemSearch(search);
  const options = useMemo(
    (): Array<PickerOption> =>
      items.map((item) => ({ detail: item.commonName, name: getItemName(item), uuid: item.uuid })),
    [items],
  );

  return (
    <SearchPicker
      {...pickerProps}
      onSearch={onSearch}
      options={options}
      ref={ref}
      warnText={hasFailed ? t('itemsNotLoaded', 'The items could not be loaded.') : undefined}
    />
  );
});

interface FoundPatient {
  identifiers?: Array<{ identifier: string; preferred?: boolean }>;
  person?: { display?: string };
  uuid: string;
}

export const PatientPicker = React.forwardRef<HTMLInputElement, PickerProps>(function PatientPicker(pickerProps, ref) {
  const { t } = useTranslation();
  const { onSearch, search } = usePickerSearch(pickerProps.value);
  const { data, error: hasFailed } = useSWR<FetchResponse<PageableResult<FoundPatient>>, Error>(
    search
      ? `${restBaseUrl}/patient?v=custom:(uuid,person:(display),identifiers:(identifier,preferred))&limit=20&q=${encodeURIComponent(search)}`
      : null,
    openmrsFetch,
  );
  const options = useMemo(
    (): Array<PickerOption> =>
      (data?.data?.results ?? []).map(({ identifiers = [], person, uuid }) => ({
        detail: (identifiers.find(({ preferred }) => preferred) ?? identifiers[0])?.identifier,
        name: inOneLine(person?.display),
        uuid,
      })),
    [data],
  );

  return (
    <SearchPicker
      {...pickerProps}
      onSearch={onSearch}
      options={options}
      placeholder={t('searchPatient', 'Search by name or identifier')}
      ref={ref}
      warnText={hasFailed ? t('patientsNotLoaded', 'The patients could not be loaded.') : undefined}
    />
  );
});
