import { openmrsFetch, restBaseUrl, useConfig } from '@openmrs/esm-framework';
import dayjs from 'dayjs';
import { useMemo } from 'react';
import useSWR from 'swr';
import { type ConfigObject, configSchema } from '../config-schema';

const resultConceptKeys = {
  edi: 'ediResultConceptUuid',
  huanca: 'huancaResultConceptUuid',
  autism: 'autismResultConceptUuid',
  skills: 'skillsResultConceptUuid',
} as const satisfies Record<string, keyof ConfigObject['earlyStimulation']>;

export type DevelopmentTest = keyof typeof resultConceptKeys;

export interface DevelopmentResult {
  display: string;
  date: string;
  needsAttention: boolean;
}

interface ResultObservation {
  concept: { uuid: string };
  value?: { uuid?: string; display?: string } | null;
  obsDatetime: string;
}

/** Last recorded result of each development test of NTS 238, keyed by test. */
export function useDevelopmentScreenings(patientUuid: string) {
  const { earlyStimulation = configSchema.earlyStimulation._default } = useConfig<ConfigObject>();
  const conceptUuids = Object.values(resultConceptKeys).map((key) => earlyStimulation[key]);
  const { data, isLoading, error } = useSWR<{ data: { results: ResultObservation[] } }, Error>(
    patientUuid
      ? `${restBaseUrl}/obs?patient=${patientUuid}&concepts=${conceptUuids.join(',')}&v=custom:(uuid,concept:(uuid),value:(uuid,display),obsDatetime)&limit=100&s=default`
      : null,
    openmrsFetch,
  );

  const results = useMemo(() => {
    const newestFirst = [...(data?.data?.results ?? [])].sort(
      (first, second) => Date.parse(second.obsDatetime) - Date.parse(first.obsDatetime),
    );
    const latest: Partial<Record<DevelopmentTest, DevelopmentResult>> = {};
    for (const test of Object.keys(resultConceptKeys) as DevelopmentTest[]) {
      const conceptUuid = earlyStimulation[resultConceptKeys[test]];
      const observation = newestFirst.find(({ concept }) => concept.uuid === conceptUuid);
      if (!observation?.value?.display) continue;
      latest[test] = {
        display: observation.value.display,
        date: dayjs(observation.obsDatetime).format('DD/MM/YYYY'),
        needsAttention: !earlyStimulation.expectedResultConceptUuids?.includes(observation.value.uuid ?? ''),
      };
    }
    return latest;
  }, [data, earlyStimulation]);

  return { results, isLoading, error };
}

export default useDevelopmentScreenings;
