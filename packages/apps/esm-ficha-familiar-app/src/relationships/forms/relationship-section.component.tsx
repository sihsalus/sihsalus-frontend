import { getCoreTranslation } from '@openmrs/esm-framework';
import { DateField, FieldGrid, FormSection, SelectField } from '@openmrs/esm-patient-common-lib';
import React from 'react';
import { useFormContext } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import type { Relative } from '../../family-partner-history/relationships.resource';
import type { RelationshipOption } from '../relationship-options';
import type { RelationshipFormValues } from './relationship-form.resource';

export interface PeriodValues {
  endDate: Date | null;
  startDate: Date | null;
}

/** Since when somebody is related to the patient, and until when. */
export const PeriodFields: React.FC = () => {
  const { t } = useTranslation();
  const { control } = useFormContext<PeriodValues>();

  return (
    <>
      <DateField
        control={control}
        label={t('startDateOptional', 'Since (optional)')}
        maxDate={new Date()}
        name="startDate"
        rules={{
          deps: ['endDate'],
          validate: (start: Date | null) =>
            !start || start <= new Date() || t('futureDateNotAllowed', 'It cannot be a date in the future'),
        }}
      />
      <DateField
        control={control}
        label={t('endDateOptional', 'Until (optional)')}
        name="endDate"
        rules={{
          validate: (end: Date | null, { startDate }) =>
            !end ||
            !startDate ||
            end >= startDate ||
            t('endDateBeforeStartDate', 'It cannot be before the date when it started'),
        }}
      />
    </>
  );
};

interface RelationshipSectionProps {
  asksPeriod?: boolean;
  options: Array<RelationshipOption>;
  /** Who is already related to the patient. */
  relatives?: Array<Relative>;
}

/** What the relative is to the patient. */
export const RelationshipSection: React.FC<RelationshipSectionProps> = ({ asksPeriod, options, relatives }) => {
  const { t } = useTranslation();
  const { control } = useFormContext<RelationshipFormValues>();

  const isRepeated = (relationship: string, { mode, person }: RelationshipFormValues) => {
    const { direction, typeUuid } = options.find(({ value }) => value === relationship) ?? {};
    return (
      mode === 'search' &&
      relatives?.some(
        (relative) =>
          !relative.endDate &&
          relative.relativeUuid === person?.uuid &&
          relative.relationshipTypeUUID === typeUuid &&
          relative.direction === direction,
      )
    );
  };

  return (
    <FormSection title={t('relationship', 'Relationship')}>
      <FieldGrid>
        <SelectField
          control={control}
          label={t('relationToPatient', 'Relationship with the patient')}
          name="relationship"
          options={options}
          rules={{
            required: getCoreTranslation('required'),
            validate: (relationship: string, values) =>
              !isRepeated(relationship, values) ||
              t('alreadyRelated', 'This person is already registered with this relationship'),
          }}
        />
        {asksPeriod ? <PeriodFields /> : null}
      </FieldGrid>
    </FormSection>
  );
};
