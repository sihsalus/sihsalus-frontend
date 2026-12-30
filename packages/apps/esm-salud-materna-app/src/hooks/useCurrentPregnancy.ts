import { useConfig } from '@openmrs/esm-framework';
import dayjs from 'dayjs';
import { useMemo } from 'react';

import type { ConfigObject } from '../config-schema';
import { encounterMatchesForm, getObservationValue, toDateString } from '../utils/pregnancy-episode-utils';

import { useMaternalEncounters } from './useMaternalEncounters';

export function useCurrentPregnancy(patientUuid: string) {
  const config = useConfig<ConfigObject>();
  const encounterTypeUuid = config.encounterTypes.prenatalControl;
  const currentPregnancyForm = config.formsList.currentPregnancy;
  const lastMenstrualPeriodConceptUuid = config.pregnancyEpisode.lastMenstrualPeriodConceptUuid;

  const { data, error, isLoading, mutate } = useMaternalEncounters(patientUuid, encounterTypeUuid);

  const currentPregnancyEncounter = useMemo(
    () =>
      (data ?? [])
        .filter((encounter) => encounterMatchesForm(encounter, currentPregnancyForm))
        .sort(
          (first, second) => new Date(second.encounterDatetime).getTime() - new Date(first.encounterDatetime).getTime(),
        )[0],
    [currentPregnancyForm, data],
  );
  const lastMenstrualPeriod = toDateString(
    getObservationValue(currentPregnancyEncounter?.obs, lastMenstrualPeriodConceptUuid),
  );

  // Without a last menstrual period, the care given on the day of the record also belongs to the pregnancy.
  const recordDay = currentPregnancyEncounter
    ? dayjs(currentPregnancyEncounter.encounterDatetime).startOf('day').toISOString()
    : undefined;

  return {
    currentPregnancyEncounter,
    pregnancyStartDate: lastMenstrualPeriod ?? recordDay,
    isLoading,
    error: error ?? null,
    mutate,
  };
}
