import { type FetchResponse, openmrsFetch, restBaseUrl, useConfig } from '@openmrs/esm-framework';
import { useMemo } from 'react';
import useSWR from 'swr';
import type { Config } from '../config-schema';
import type { TriageVitals } from '../emergency-workflow/utils';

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

/** The last value of each vital sign recorded at triage during a visit, and when the last record was made. */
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

  const { recordedAt, vitals } = useMemo(() => {
    const { concepts, encounterTypeUuid } = triageEncounter;
    const encounters = (visit?.encounters ?? [])
      .filter(({ encounterType, voided }) => encounterType?.uuid === encounterTypeUuid && !voided)
      .sort((a, b) => new Date(b.encounterDatetime).valueOf() - new Date(a.encounterDatetime).valueOf());
    const observations = encounters.flatMap(({ obs }) => obs ?? []).filter(({ voided }) => !voided);
    const getValue = (conceptUuid: string) => {
      const value = observations.find(({ concept }) => concept?.uuid === conceptUuid)?.value;
      return typeof value === 'number' ? value : undefined;
    };

    const vitals: TriageVitals = {
      systolicBp: getValue(concepts.systolicBloodPressureUuid),
      diastolicBp: getValue(concepts.diastolicBloodPressureUuid),
      heartRate: getValue(concepts.pulseUuid),
      respiratoryRate: getValue(concepts.respiratoryRateUuid),
      oxygenSaturation: getValue(concepts.oxygenSaturationUuid),
      temperature: getValue(concepts.temperatureUuid),
      glasgowComaScale: getValue(concepts.glasgowTotalUuid),
    };
    return { recordedAt: encounters[0]?.encounterDatetime ?? null, vitals };
  }, [triageEncounter, visit]);

  return { hasFailed: Boolean(error), isLoading: isReading, recordedAt, vitals };
}
