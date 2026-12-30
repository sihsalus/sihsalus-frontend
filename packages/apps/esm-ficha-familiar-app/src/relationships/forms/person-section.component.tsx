import { getCoreTranslation, useConfig } from '@openmrs/esm-framework';
import {
  ChoiceField,
  DateField,
  FieldGrid,
  FormSection,
  InlineNotice,
  SelectField,
  TextField,
} from '@openmrs/esm-patient-common-lib';
import React from 'react';
import { Controller, useFormContext, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import type { ConfigObject } from '../../config-schema';
import { PersonPicker } from './person-picker.component';
import { getAnswers, type RelationshipFormValues } from './relationship-form.resource';

/** What the server keeps of each name. */
const nameLength = 50;
const longestLife = 120;

const isWholeNumber = (text: string, highest: number) => /^\d{1,3}$/.test(text) && Number(text) <= highest;

const NewPersonFields: React.FC = () => {
  const { t } = useTranslation();
  const config = useConfig<ConfigObject>();
  const { control, getValues } = useFormContext<RelationshipFormValues>();
  const isBirthdateKnown = useWatch({ control, name: 'isBirthdateKnown' }) === 'yes';
  const isWritten = (text: string) => Boolean(text.trim()) || getCoreTranslation('required');

  return (
    <>
      <FieldGrid>
        <TextField
          control={control}
          label={t('firstName', 'First name')}
          maxLength={nameLength}
          name="givenName"
          rules={{ validate: isWritten }}
        />
        <TextField
          control={control}
          label={t('middleNameOptional', 'Middle name (optional)')}
          maxLength={nameLength}
          name="middleName"
        />
        <TextField
          control={control}
          label={t('lastName', 'First surname')}
          maxLength={nameLength}
          name="familyName"
          rules={{ validate: isWritten }}
        />
        <TextField
          control={control}
          label={t('lastName2Optional', 'Second surname (optional)')}
          maxLength={nameLength}
          name="familyName2"
        />
      </FieldGrid>
      <ChoiceField
        control={control}
        label={t('sex', 'Sex')}
        name="gender"
        options={[
          { label: t('female', 'Female'), value: 'F' },
          { label: t('male', 'Male'), value: 'M' },
        ]}
        rules={{ required: getCoreTranslation('required') }}
      />
      <ChoiceField
        control={control}
        label={t('isBirthdateKnown', 'Is the date of birth known?')}
        name="isBirthdateKnown"
        options={[
          { label: t('yes', 'Yes'), value: 'yes' },
          { label: t('noOnlyTheAge', 'No, only the approximate age'), value: 'no' },
        ]}
      />
      {isBirthdateKnown ? (
        <FieldGrid>
          <DateField
            control={control}
            key="birthdate"
            label={t('dateOfBirth', 'Date of birth')}
            maxDate={new Date()}
            name="birthdate"
            rules={{
              validate: (date: Date | null) =>
                date
                  ? date <= new Date() || t('futureDateNotAllowed', 'It cannot be a date in the future')
                  : getCoreTranslation('required'),
            }}
          />
        </FieldGrid>
      ) : (
        <FieldGrid size="short">
          <TextField
            control={control}
            inputMode="numeric"
            key="years"
            label={t('ageInYears', 'Years')}
            maxLength={3}
            name="years"
            rules={{
              validate: (years: string) => {
                if (years) {
                  return isWholeNumber(years, longestLife) || t('wrongYears', 'From 0 to 120');
                }
                return Boolean(getValues('months')) || getCoreTranslation('required');
              },
            }}
          />
          <TextField
            control={control}
            inputMode="numeric"
            key="months"
            label={t('ageInMonths', 'Months')}
            maxLength={2}
            name="months"
            rules={{
              deps: ['years'],
              validate: (months: string) => !months || isWholeNumber(months, 11) || t('wrongMonths', 'From 0 to 11'),
            }}
          />
        </FieldGrid>
      )}
      <FieldGrid>
        <SelectField
          control={control}
          label={t('maritalStatusOptional', 'Marital status (optional)')}
          name="maritalStatus"
          options={getAnswers(config, config.concepts.maritalStatusConceptUuid)}
        />
        <TextField
          control={control}
          inputMode="tel"
          label={t('phoneNumberOptional', 'Telephone (optional)')}
          maxLength={nameLength}
          name="phoneNumber"
        />
        <TextField
          control={control}
          label={t('addressOptional', 'Address or reference (optional)')}
          maxLength={255}
          name="address"
        />
      </FieldGrid>
    </>
  );
};

interface PersonSectionProps {
  /** Whether the new person is already registered, and only the relationship is missing. */
  isPersonCreated: boolean;
  patientUuid: string;
}

/** Who the relative is: somebody already registered, or somebody new. */
export const PersonSection: React.FC<PersonSectionProps> = ({ isPersonCreated, patientUuid }) => {
  const { t } = useTranslation();
  const { control } = useFormContext<RelationshipFormValues>();
  const mode = useWatch({ control, name: 'mode' });

  if (isPersonCreated) {
    return (
      <InlineNotice
        subtitle={t(
          'personAlreadyCreatedRetry',
          'Only the relationship is missing. Save again: nobody will be registered twice.',
        )}
        title={t('personAlreadyCreated', 'The person is already registered')}
      />
    );
  }

  return (
    <FormSection title={t('person', 'Person')}>
      <ChoiceField
        control={control}
        label={t('whoIsIt', 'Who is it?')}
        name="mode"
        options={[
          { label: t('searchPerson', 'Somebody already registered'), value: 'search' },
          { label: t('createRelative', 'Somebody new'), value: 'create' },
        ]}
      />
      {mode === 'search' ? (
        <Controller
          control={control}
          name="person"
          render={({ field, fieldState }) => (
            <PersonPicker
              invalidText={fieldState.error?.message}
              onChange={field.onChange}
              patientUuid={patientUuid}
              ref={field.ref}
              value={field.value}
            />
          )}
          // Whether the relationship is repeated depends on who it is with.
          rules={{ deps: ['relationship'], required: getCoreTranslation('required') }}
        />
      ) : (
        <NewPersonFields />
      )}
    </FormSection>
  );
};
