import { useConfig } from '@openmrs/esm-framework';

import type { ConfigObject } from '../config-schema';
import {
  encounterMatchesForm,
  getObservationValue,
  isWithinPregnancyEpisode,
  type MaternalEncounter,
  toDateString,
} from '../utils/pregnancy-episode-utils';

import { useCurrentPregnancy } from './useCurrentPregnancy';
import { useMaternalEncounters } from './useMaternalEncounters';

function readDates(encounters: MaternalEncounter[] | undefined, formIdentifier: string, conceptUuid: string) {
  return (encounters ?? [])
    .filter((encounter) => encounterMatchesForm(encounter, formIdentifier))
    .map((encounter) => toDateString(getObservationValue(encounter.obs, conceptUuid)))
    .filter((date): date is string => Boolean(date));
}

/** When the current pregnancy ended, from the form of the delivery or abortion or from the summary of the delivery. */
export function useDelivery(patientUuid: string) {
  const { encounterTypes, formsList, pregnancyEpisode } = useConfig<ConfigObject>();
  const pregnancy = useCurrentPregnancy(patientUuid);
  const maternalCare = useMaternalEncounters(patientUuid, encounterTypes.prenatalControl);
  const hospitalCare = useMaternalEncounters(patientUuid, encounterTypes.hospitalization);
  const { pregnancyStartDate } = pregnancy;

  const deliveryDate = [
    ...readDates(maternalCare.data, formsList.deliveryOrAbortion, pregnancyEpisode.terminationDateConceptUuid),
    ...readDates(hospitalCare.data, formsList.SummaryOfLaborAndPostpartum, pregnancyEpisode.deliveryDateConceptUuid),
  ]
    .filter((date) => !pregnancyStartDate || isWithinPregnancyEpisode(date, pregnancyStartDate))
    .sort((first, second) => new Date(second).getTime() - new Date(first).getTime())[0];

  return {
    deliveryDate,
    error: pregnancy.error ?? maternalCare.error ?? hospitalCare.error ?? null,
    isLoading: pregnancy.isLoading || maternalCare.isLoading || hospitalCare.isLoading,
  };
}
