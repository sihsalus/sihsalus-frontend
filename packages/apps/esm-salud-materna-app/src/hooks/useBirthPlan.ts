import { useConfig } from '@openmrs/esm-framework';
import { getObservationAnswer } from '@openmrs/esm-patient-common-lib';
import { useMemo } from 'react';

import type { ConfigObject } from '../config-schema';
import {
  encounterMatchesForm,
  flattenMaternalObservations,
  isWithinPregnancyEpisode,
} from '../utils/pregnancy-episode-utils';

import { useCurrentPregnancy } from './useCurrentPregnancy';
import { useMaternalEncounters } from './useMaternalEncounters';

interface BirthPlanResult {
  hasBirthPlan: boolean;
  /** Date and time of the latest record of the plan, as the server sends them. */
  planDate: string | null;
  /** Where the mother decided to give birth. */
  deliveryPlace: string | null;
  transport: string | null;
  encounterUuid: string | null;
  /** The form of that record: the plan can be written whole or one consultation at a time. */
  formUuid: string | null;
  isLoading: boolean;
  error: Error | null;
  mutate: () => void;
}

export function useBirthPlan(patientUuid: string): BirthPlanResult {
  const config = useConfig<ConfigObject>();
  const { pregnancyStartDate, isLoading: isPregnancyLoading, error: pregnancyError } = useCurrentPregnancy(patientUuid);
  const { encounterTypeUuid, consultationForms, deliveryPlaceConceptUuid, transportConceptUuid } = config.birthPlan;
  const formIdentifier = config.formsList.birthPlanForm;
  const { data, isLoading, error, mutate } = useMaternalEncounters(patientUuid, encounterTypeUuid);

  const result = useMemo(() => {
    const encounters = (data ?? [])
      .filter(
        (candidate) =>
          [formIdentifier, ...(consultationForms ?? [])].some((form) => encounterMatchesForm(candidate, form)) &&
          (!pregnancyStartDate || isWithinPregnancyEpisode(candidate.encounterDatetime, pregnancyStartDate)),
      )
      .sort(
        (first, second) => new Date(second.encounterDatetime).getTime() - new Date(first.encounterDatetime).getTime(),
      );
    const latest = encounters[0];

    // Each consultation records its own part, so every answer comes from the latest record that has it.
    const observations = encounters.flatMap((encounter) => flattenMaternalObservations(encounter.obs));
    const getAnswer = (conceptUuid?: string) => {
      const observation = conceptUuid
        ? observations.find((candidate) => candidate.concept?.uuid === conceptUuid)
        : undefined;
      return (observation && getObservationAnswer(observation)) || null;
    };

    return {
      hasBirthPlan: Boolean(latest),
      planDate: latest?.encounterDatetime ?? null,
      deliveryPlace: getAnswer(deliveryPlaceConceptUuid),
      transport: getAnswer(transportConceptUuid),
      encounterUuid: latest?.uuid ?? null,
      formUuid: latest?.form?.uuid ?? null,
    };
  }, [consultationForms, data, deliveryPlaceConceptUuid, formIdentifier, pregnancyStartDate, transportConceptUuid]);

  return {
    ...result,
    isLoading: isPregnancyLoading || isLoading,
    error: pregnancyError ?? error ?? null,
    mutate: () => {
      void mutate();
    },
  };
}

export default useBirthPlan;
