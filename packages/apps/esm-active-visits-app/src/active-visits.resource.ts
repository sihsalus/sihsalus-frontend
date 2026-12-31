import { useSession, type Visit } from '@openmrs/esm-framework';
import { fetchFacilityActiveVisits } from '@openmrs/esm-patient-common-lib';
import useSWR from 'swr';

const visitPageSize = 50;
const activeVisitsCacheKey = 'sihsalus-facility-active-visits';
const visitRepresentation =
  'custom:(uuid,patient:(uuid,identifiers:(identifier,uuid,identifierType:(name,uuid)),' +
  'person:(age,birthdate,display,gender,uuid,attributes:(value,attributeType:(uuid,display)))),' +
  'visitType:(uuid,name,display),location:(uuid,name,display),startDatetime,stopDatetime,' +
  'encounters:(encounterDatetime,obs:(uuid,concept:(uuid,display),value)))';

export function getFacilityActiveVisits(facilityLocationUuid: string) {
  return fetchFacilityActiveVisits<Visit>(facilityLocationUuid, {
    pageSize: visitPageSize,
    representation: visitRepresentation,
  });
}

export function useFacilityActiveVisits() {
  const facilityLocationUuid = useSession()?.sessionLocation?.uuid;
  const { data, error, isLoading, isValidating } = useSWR<Array<Visit>, Error>(
    facilityLocationUuid ? [activeVisitsCacheKey, facilityLocationUuid] : null,
    () => (facilityLocationUuid ? getFacilityActiveVisits(facilityLocationUuid) : Promise.resolve([])),
  );
  const visits = data ?? [];

  return {
    visits,
    error,
    isLoading,
    isValidating,
    totalResults: data?.length,
  };
}
