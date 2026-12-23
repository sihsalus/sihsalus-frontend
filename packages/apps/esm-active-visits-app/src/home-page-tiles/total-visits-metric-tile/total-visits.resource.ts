import { openmrsFetch, restBaseUrl } from '@openmrs/esm-framework';
import dayjs from 'dayjs';
import useSWR from 'swr';

const useTotalVisits = () => {
  // Ask the server for the total instead of counting the list: a list stops at the page size, so on a
  // busy day it would report fewer visits than there were.
  const searchParams = new URLSearchParams({
    fromStartDate: dayjs().format('YYYY-MM-DD'),
    includeInactive: 'true',
    limit: '1',
    totalCount: 'true',
    v: 'custom:(uuid)',
  });

  const { data, error, isLoading } = useSWR<{ data: { totalCount?: number } }, Error>(
    `${restBaseUrl}/visit?${searchParams.toString()}`,
    openmrsFetch,
  );

  return {
    count: data?.data?.totalCount,
    error,
    isLoading,
  };
};

export default useTotalVisits;
