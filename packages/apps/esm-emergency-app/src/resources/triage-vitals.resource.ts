import { type FetchResponse, openmrsFetch, restBaseUrl, useConfig } from '@openmrs/esm-framework';
import { useMemo } from 'react';
import useSWR from 'swr';
import type { Config } from '../config-schema';
import type { TriageVitals } from '../emergency-workflow/utils';

export type MeasuredSign = Exclude<keyof TriageVitals, 'onSupplementalOxygen' | 'consciousness'>;

interface VisitWithObservations {
  encounters?: Array<{
    encounterDatetime: string;
    encounterType?: { uuid: string } | null;
    voided?: boolean;
    obs?: Array<{ concept?: { uuid: string } | null; value?: unknown; voided?: boolean }>;
  }>;
}

const representation =
  'custom:(encounters:(encounterDatetime,voided,encounterType:(uuid),obs:(voided,value,concept:(uuid))))';

/**
 * The last value of each vital sign recorded at triage during a visit, and when the last record was made.
 * A sign that was not measured then keeps its previous value, and `earlierTimes` says when it is from.
 */
export function useTriageVitals(visitUuid: string | undefined) {
  const { triageEncounter } = useConfig<Config>();
  const { data, error, isLoading, isValidating } = useSWR<FetchResponse<VisitWithObservations>, Error>(
    visitUuid ? `${restBaseUrl}/visit/${visitUuid}?v=${representation}` : null,
    openmrsFetch,
    // The professional is deciding with these values: they must not change meanwhile.
    { revalidateOnFocus: false, revalidateOnReconnect: false },
  );

  // What was read before may lack the record that has just been saved.
  const isReading = isLoading || isValidating;
  const visit = isReading || error ? undefined : data?.data;

  const { earlierTimes, recordedAt, vitals } = useMemo(() => {
    const { concepts, encounterTypeUuid } = triageEncounter;
    const encounters = (visit?.encounters ?? [])
      .filter(({ encounterType, voided }) => encounterType?.uuid === encounterTypeUuid && !voided)
      .sort((a, b) => new Date(b.encounterDatetime).valueOf() - new Date(a.encounterDatetime).valueOf());
    const recordedAt = encounters[0]?.encounterDatetime ?? null;
    const observations = encounters
      .flatMap(({ encounterDatetime, obs }) => (obs ?? []).map((observation) => ({ ...observation, encounterDatetime })))
      .filter(({ voided }) => !voided);
    const getObservation = (conceptUuid: string) =>
      observations.find(({ concept, value }) => concept?.uuid === conceptUuid && typeof value === 'number');

    const signs: Array<[sign: MeasuredSign, conceptUuid: string]> = [
      ['systolicBp', concepts.systolicBloodPressureUuid],
      ['diastolicBp', concepts.diastolicBloodPressureUuid],
      ['heartRate', concepts.pulseUuid],
      ['respiratoryRate', concepts.respiratoryRateUuid],
      ['oxygenSaturation', concepts.oxygenSaturationUuid],
      ['temperature', concepts.temperatureUuid],
      ['glasgowComaScale', concepts.glasgowTotalUuid],
    ];

    const vitals: TriageVitals = {};
    const earlierTimes: Partial<Record<MeasuredSign, string>> = {};
    for (const [sign, conceptUuid] of signs) {
      const observation = getObservation(conceptUuid);
      if (!observation) continue;
      vitals[sign] = Number(observation.value);
      if (observation.encounterDatetime !== recordedAt) earlierTimes[sign] = observation.encounterDatetime;
    }
    return { earlierTimes, recordedAt, vitals };
  }, [triageEncounter, visit]);

  return { earlierTimes, hasFailed: Boolean(error), isLoading: isReading, recordedAt, vitals };
}
