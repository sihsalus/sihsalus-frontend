import { type FetchResponse, type OpenmrsResource, openmrsFetch, restBaseUrl } from '@openmrs/esm-framework';
import useSWR from 'swr';

export function usePatientPendingOrders(patientUuid: string, orderTypeUUid: string, visitStartDate: string) {
  const apiUrl =
    patientUuid && orderTypeUUid && visitStartDate
      ? // Signing the orders of a patient refreshes every address that starts with their orders.
        `${restBaseUrl}/order?patient=${patientUuid}&includeNullFulfillerStatus=true&orderTypes=${orderTypeUUid}&activatedOnOrAfterDate=${visitStartDate}&excludeCanceledAndExpired=true&excludeDiscontinueOrders=true`
      : null;
  const { data, ...rest } = useSWR<FetchResponse<{ results: Array<OpenmrsResource> }>, Error>(apiUrl, openmrsFetch);

  return {
    orders: data?.data.results,
    count: data?.data.results.length,
    ...rest,
  };
}
