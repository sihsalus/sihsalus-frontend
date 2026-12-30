import { type FetchResponse, openmrsFetch, restBaseUrl } from '@openmrs/esm-framework';
import { useMemo } from 'react';
import useSWR from 'swr';

interface VisitWithDiagnoses {
  uuid: string;
  encounters?: Array<{
    uuid: string;
    voided?: boolean;
    diagnoses?: Array<{ uuid: string; display?: string; rank?: number; voided?: boolean }>;
  }>;
}

const representation = 'custom:(uuid,encounters:(uuid,voided,diagnoses:(uuid,display,rank,voided)))';

/** Names of the diagnoses recorded during a visit, principal ones first and without repetitions. */
export function useVisitDiagnoses(visitUuid?: string | null) {
  const { data, error, isLoading } = useSWR<FetchResponse<VisitWithDiagnoses>, Error>(
    visitUuid ? `${restBaseUrl}/visit/${visitUuid}?v=${representation}` : null,
    openmrsFetch,
  );

  const diagnoses = useMemo(() => {
    const recorded = (data?.data?.encounters ?? [])
      .filter((encounter) => !encounter.voided)
      .flatMap((encounter) => encounter.diagnoses ?? [])
      .filter((diagnosis) => !diagnosis.voided)
      .sort((a, b) => (a.rank ?? Number.MAX_SAFE_INTEGER) - (b.rank ?? Number.MAX_SAFE_INTEGER));
    return Array.from(new Set(recorded.map(({ display }) => display?.trim() ?? '').filter(Boolean)));
  }, [data]);

  return { diagnoses, error, isLoading };
}
