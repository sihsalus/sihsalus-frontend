import { useConfig } from '@openmrs/esm-framework';
import { useMemo } from 'react';

import type { ConfigObject } from '../config-schema';
import {
  encounterMatchesForm,
  flattenMaternalObservations,
  getObservationValue,
  isWithinPregnancyEpisode,
  type MaternalEncounter,
  type MaternalObservation,
  toDateString,
} from '../utils/pregnancy-episode-utils';

import { useCurrentPregnancy } from './useCurrentPregnancy';
import { useMaternalEncounters } from './useMaternalEncounters';

export interface RecordedControl {
  id: string;
  date: string;
  observations: MaternalObservation[];
}

export interface RecordedControls {
  /** In the order in which they happened. */
  controls: RecordedControl[];
  /**
   * Only for the controls of a pregnancy. When it is false, those of other pregnancies cannot be told apart, so all
   * of them are returned.
   */
  hasPregnancyRecord?: boolean;
  error: Error | null;
  isLoading: boolean;
  isValidating: boolean;
  mutate: () => void;
}

interface ControlSource {
  encounterTypeUuid?: string;
  formIdentifier?: string;
  /** Set it when one form records several controls, each one in its own group with its own time. */
  group?: { conceptUuid: string; timeConceptUuid: string };
}

function readControls(encounters: MaternalEncounter[] | undefined, source: ControlSource): RecordedControl[] {
  return (encounters ?? [])
    .filter((encounter) => encounterMatchesForm(encounter, source.formIdentifier))
    .flatMap((encounter) => {
      const { group } = source;
      if (!group) {
        return [
          {
            id: encounter.uuid,
            date: encounter.encounterDatetime,
            observations: flattenMaternalObservations(encounter.obs),
          },
        ];
      }

      return (encounter.obs ?? [])
        .filter((observation) => observation.concept?.uuid === group.conceptUuid)
        .map((observation, index) => ({
          id: observation.uuid ?? `${encounter.uuid}-${index}`,
          date:
            toDateString(getObservationValue(observation.groupMembers, group.timeConceptUuid)) ??
            encounter.encounterDatetime,
          observations: flattenMaternalObservations(observation.groupMembers),
        }));
    });
}

function useRecordedControls(
  patientUuid: string,
  source: ControlSource,
  otherSource: ControlSource = {},
): RecordedControls {
  const encounters = useMaternalEncounters(patientUuid, source.encounterTypeUuid);
  const otherEncounters = useMaternalEncounters(patientUuid, otherSource.encounterTypeUuid);
  const error = encounters.error ?? otherEncounters.error ?? null;
  const isLoading = encounters.isLoading || otherEncounters.isLoading;

  const controls =
    error || isLoading
      ? []
      : [...readControls(encounters.data, source), ...readControls(otherEncounters.data, otherSource)].sort(
          (first, second) => new Date(first.date).getTime() - new Date(second.date).getTime(),
        );

  return {
    controls,
    error,
    isLoading,
    isValidating: isLoading || encounters.isValidating || otherEncounters.isValidating,
    mutate: () => {
      void encounters.mutate();
      void otherEncounters.mutate();
    },
  };
}

/** The controls of the current pregnancy. */
function usePregnancyControls(patientUuid: string, source: ControlSource, otherSource?: ControlSource) {
  const { error, isLoading, pregnancyStartDate } = useCurrentPregnancy(patientUuid);
  const recorded = useRecordedControls(patientUuid, source, otherSource);

  return {
    ...recorded,
    controls:
      error || isLoading
        ? []
        : recorded.controls.filter(
            ({ date }) => !pregnancyStartDate || isWithinPregnancyEpisode(date, pregnancyStartDate),
          ),
    hasPregnancyRecord: Boolean(pregnancyStartDate),
    error: error ?? recorded.error,
    isLoading: isLoading || recorded.isLoading,
    isValidating: isLoading || recorded.isValidating,
  };
}

/** Everything that was recorded with a form, whichever the pregnancy. */
export function useFormControls(patientUuid: string, encounterTypeUuid: string, formIdentifier: string) {
  return useRecordedControls(patientUuid, { encounterTypeUuid, formIdentifier });
}

export function usePrenatalControls(patientUuid: string): RecordedControls {
  const { encounterTypes, formsList } = useConfig<ConfigObject>();
  return usePregnancyControls(patientUuid, {
    encounterTypeUuid: encounterTypes.prenatalControl,
    formIdentifier: formsList.atencionPrenatal,
  });
}

export function usePostpartumControls(patientUuid: string): RecordedControls {
  const { encounterTypes, formsList } = useConfig<ConfigObject>();
  return usePregnancyControls(patientUuid, {
    encounterTypeUuid: encounterTypes.postnatalControl,
    formIdentifier: formsList.postpartumControl,
  });
}

/** The first hours are recorded in their own form or in the summary of the delivery. */
export function useImmediatePostpartumControls(patientUuid: string): RecordedControls {
  const { encounterTypes, formsList, immediatePostpartum } = useConfig<ConfigObject>();
  const group = useMemo(
    () => ({ conceptUuid: immediatePostpartum.groupConceptUuid, timeConceptUuid: immediatePostpartum.timeConceptUuid }),
    [immediatePostpartum],
  );
  return usePregnancyControls(
    patientUuid,
    { encounterTypeUuid: encounterTypes.prenatalControl, formIdentifier: formsList.immediatePostpartumPeriod, group },
    {
      encounterTypeUuid: encounterTypes.hospitalization,
      formIdentifier: formsList.SummaryOfLaborAndPostpartum,
      group,
    },
  );
}
