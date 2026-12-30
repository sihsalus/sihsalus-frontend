import { useConfig } from '@openmrs/esm-framework';
import dayjs from 'dayjs';
import { useMemo } from 'react';

import type { ConfigObject } from '../config-schema';

import useEncountersCRED, { encounterMatchesFormIdentifier } from './useEncountersCRED';

const screeningDefinitions = [
  { formKey: 'anemiaScreeningForm', name: 'Hemoglobina', translationKey: 'screeningHemoglobin' },
  { formKey: 'ediDevelopmentForm', name: 'Desarrollo infantil', translationKey: 'screeningDevelopment' },
  { formKey: 'violenceDisciplineScreeningForm', name: 'Violencia y maltrato', translationKey: 'screeningViolence' },
  { formKey: 'visualScreeningForm', name: 'Tamizaje visual', translationKey: 'screeningVisual' },
  { formKey: 'hearingScreeningForm', name: 'Evaluación auditiva', translationKey: 'screeningHearing' },
] as const satisfies ReadonlyArray<{
  formKey: keyof ConfigObject['formsList'];
  name: string;
  translationKey: string;
}>;

/** Returns the date of the latest known record for each screening category. */
export function useScreeningIndicators(patientUuid: string) {
  const { formsList } = useConfig<ConfigObject>();
  const { encounters, isLoading, error } = useEncountersCRED(patientUuid);

  const screenings = useMemo(
    () =>
      screeningDefinitions.map(({ formKey, name, translationKey }) => {
        const recordedAt = (encounters ?? [])
          .filter((encounter) => encounterMatchesFormIdentifier(encounter, formsList[formKey]))
          .map(({ encounterDatetime }) => Date.parse(encounterDatetime ?? ''))
          .filter(Number.isFinite);

        return {
          name,
          translationKey,
          date: recordedAt.length ? dayjs(Math.max(...recordedAt)).format('DD/MM/YYYY') : null,
        };
      }),
    [encounters, formsList],
  );

  return { screenings, isLoading, error };
}

export default useScreeningIndicators;
