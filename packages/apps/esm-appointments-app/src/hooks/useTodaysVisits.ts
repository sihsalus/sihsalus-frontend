import { restBaseUrl } from '@openmrs/esm-framework';
import { fetchAllRestResults } from '@openmrs/esm-patient-common-lib';
import useSWR from 'swr';

const activeVisitsCacheKey = 'sihsalus-active-visits-with-appointment-links';
// Stay within the OpenMRS REST absolute page-size default so this MFE does not
// depend on a distro-specific `webservices.rest.maxResultsAbsolute` override.
const activeVisitsPageSize = 100;
const activeVisitRepresentation =
  'custom:(uuid,patient:(uuid),startDatetime,stopDatetime,attributes:(value,attributeType:(uuid)))';

interface ActiveAppointmentVisit {
  uuid: string;
  patient?: { uuid?: string };
  startDatetime?: string;
  stopDatetime?: string | null;
  attributes?: Array<{
    value?: unknown;
    attributeType?: { uuid?: string };
  }>;
}

export function getAllActiveVisits() {
  const searchParams = new URLSearchParams({
    includeInactive: 'false',
    includeParentLocations: 'true',
    limit: String(activeVisitsPageSize),
    startIndex: '0',
    v: activeVisitRepresentation,
  });
  return fetchAllRestResults<ActiveAppointmentVisit>(`${restBaseUrl}/visit?${searchParams}`, { cache: 'no-store' });
}

/**
 * Custom hook to fetch visits from the OpenMRS REST API.
 * Fetches all active visits, including visits that started before today.
 * @returns An object containing the visits, isLoading flag, and error message.
 */
export const useTodaysVisits = () => {
  const { data, error, isLoading, mutate } = useSWR<Array<ActiveAppointmentVisit>>(
    activeVisitsCacheKey,
    getAllActiveVisits,
  );
  const visits = data ?? [];

  return { isLoading, visits, error, mutateVisit: mutate };
};
