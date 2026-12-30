import { useConfig } from '@openmrs/esm-framework';
import { useMemo } from 'react';

import type { ConfigObject } from '../config-schema';
import {
  encounterMatchesForm,
  isWithinPregnancyEpisode,
  type MaternalObservation,
} from '../utils/pregnancy-episode-utils';

import { useCurrentPregnancy } from './useCurrentPregnancy';
import { useMaternalEncounters } from './useMaternalEncounters';

const getTime = (date?: string) => new Date(date ?? '').getTime();

/** The groups of answers of the monitoring of labour, the latest first. */
export function usePartograph(patientUuid: string) {
  const { partography } = useConfig<ConfigObject>();
  const { pregnancyStartDate, isLoading: isPregnancyLoading, error: pregnancyError } = useCurrentPregnancy(patientUuid);
  const { encounterTypeUuid, formUuid, progressConceptUuid } = partography;
  const { data, error, isLoading, isValidating, mutate } = useMaternalEncounters(patientUuid, encounterTypeUuid);

  const encounters = useMemo<MaternalObservation[]>(
    () =>
      (data ?? [])
        // Without a record of the pregnancy, what was just written in the form still has to be seen.
        .filter(
          (encounter) =>
            (!formUuid || encounterMatchesForm(encounter, formUuid)) &&
            (!pregnancyStartDate || isWithinPregnancyEpisode(encounter.encounterDatetime, pregnancyStartDate)),
        )
        .flatMap((encounter) => encounter.obs ?? [])
        .filter(
          (observation) =>
            observation.concept?.uuid === progressConceptUuid && Boolean(observation.groupMembers?.length),
        )
        .sort((first, second) => getTime(second.obsDatetime) - getTime(first.obsDatetime)),
    [data, formUuid, pregnancyStartDate, progressConceptUuid],
  );

  return {
    encounters,
    isLoading: isPregnancyLoading || isLoading,
    isValidating,
    error: pregnancyError ?? error ?? null,
    mutate,
  };
}
