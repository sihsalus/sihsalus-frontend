import { type PickerOption, SearchPicker, usePickerSearch } from '@openmrs/esm-patient-common-lib';
import React from 'react';
import { type Control, useController } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useProfessionals } from '../roster.resource';
import { type ShiftFormValues } from './shift-form.workspace';

/** Who works in the shifts. */
export const ProfessionalField: React.FC<{ control: Control<ShiftFormValues> }> = ({ control }) => {
  const { t } = useTranslation();
  const { field, fieldState } = useController({
    control,
    name: 'professional',
    rules: {
      validate: (professional: PickerOption | null) =>
        Boolean(professional) || t('chooseProfessional', 'Elija a un profesional'),
    },
  });
  const { onSearch, search } = usePickerSearch(field.value);
  const { error: searchFailed, isLoading, options } = useProfessionals(search);

  const getWarning = () => {
    if (searchFailed) {
      return t('professionalsNotLoaded', 'No se pudo buscar a los profesionales.');
    }
    return search && !isLoading && !options.length
      ? t('professionalNotFound', 'Ningún profesional tiene ese nombre.')
      : undefined;
  };

  return (
    <SearchPicker
      invalidText={fieldState.error?.message}
      label={t('professional', 'Profesional')}
      onChange={field.onChange}
      onSearch={onSearch}
      options={options}
      ref={field.ref}
      value={field.value}
      warnText={getWarning()}
    />
  );
};
