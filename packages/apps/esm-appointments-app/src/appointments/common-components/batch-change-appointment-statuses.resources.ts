import { restBaseUrl, type Visit } from '@openmrs/esm-framework';
import { fetchAllRestResultsWithHeaders } from '@openmrs/esm-patient-common-lib';

export function getActiveVisitsForPatient(
  patientUuid: string,
  abortController?: AbortController,
  v?: string,
  limit = '2',
) {
  const custom = v ?? `default`;

  const searchParams = new URLSearchParams({
    patient: patientUuid,
    v: custom,
    includeInactive: 'false',
    limit,
  });

  return fetchAllRestResultsWithHeaders<Visit>(`${restBaseUrl}/visit?${searchParams}`, {
    cache: 'no-store',
    signal: abortController?.signal,
    headers: {
      'Content-type': 'application/json',
    },
  });
}
