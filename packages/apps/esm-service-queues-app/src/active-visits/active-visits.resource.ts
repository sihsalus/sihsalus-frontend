import { useSession } from '@openmrs/esm-framework';
import { fetchFacilityActiveVisits } from '@openmrs/esm-patient-common-lib';
import dayjs from 'dayjs';
import isToday from 'dayjs/plugin/isToday';
import useSWR from 'swr';

dayjs.extend(isToday);

const activeVisitsCacheKey = 'sihsalus-service-queues-active-visits';
const visitPageSize = 100;
const visitRepresentation = 'custom:(uuid,patient:(uuid),startDatetime)';

interface QueueVisit {
  uuid: string;
  patient?: { uuid: string };
  startDatetime?: string;
}

export function getAllActiveVisits(locationUuid: string, startDate: string) {
  return fetchFacilityActiveVisits<QueueVisit>(locationUuid, {
    fromStartDate: startDate,
    pageSize: visitPageSize,
    representation: visitRepresentation,
  });
}

export function useActiveVisits(locationUuid?: string | null) {
  const sessionLocationUuid = useSession()?.sessionLocation?.uuid;
  const effectiveLocationUuid = locationUuid ?? sessionLocationUuid;
  const startDate = dayjs().format('YYYY-MM-DD');
  const { data, error, isLoading, isValidating } = useSWR<Array<QueueVisit>>(
    effectiveLocationUuid ? [activeVisitsCacheKey, effectiveLocationUuid, startDate] : null,
    () => (effectiveLocationUuid ? getAllActiveVisits(effectiveLocationUuid, startDate) : Promise.resolve([])),
  );

  const uniquePatientUuids = new Set<string>();
  data?.forEach((visit) => {
    const patientUuid = visit.patient?.uuid;
    if (patientUuid && visit.startDatetime && dayjs(visit.startDatetime).isToday()) {
      uniquePatientUuids.add(patientUuid);
    }
  });

  return {
    activeVisitsCount: data ? uniquePatientUuids.size : undefined,
    isLoading,
    error,
    isValidating,
  };
}
