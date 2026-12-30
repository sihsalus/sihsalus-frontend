import { openmrsFetch, restBaseUrl, translateFrom } from '@openmrs/esm-framework';
import useSWR from 'swr';

import { fetchAllOrders } from './fetchAllOrders';
import type { Order, PriorityOption } from './types';

const patientChartAppModuleName = '@sihsalus/esm-patient-chart-app';

export const drugCustomRepresentation =
  'custom:(uuid,dosingType,orderNumber,accessionNumber,' +
  'patient:ref,action,careSetting:ref,previousOrder:ref,dateActivated,scheduledDate,dateStopped,autoExpireDate,' +
  'orderType:ref,encounter:ref,orderer:(uuid,display,person:(display)),orderReason,orderReasonNonCoded,orderType,urgency,instructions,' +
  'commentToFulfiller,drug:(uuid,display,strength,dosageForm:(display,uuid),concept),dose,doseUnits:ref,' +
  'frequency:ref,asNeeded,asNeededCondition,quantity,quantityUnits:ref,numRefills,dosingInstructions,' +
  'duration,durationUnits:ref,route:ref,brandName,dispenseAsWritten)';

const fetchNewestFirst = async (url: string) =>
  (await fetchAllOrders<Order>(url)).sort((a, b) => b.dateActivated.localeCompare(a.dateActivated));

/**
 * Every order of a patient, the newest first. The server answers by pages and starts with the oldest
 * orders, so reading only the first page would leave out the newest ones.
 */
export function usePatientOrders(patientUuid?: string | null, careSettingUuid?: string | null) {
  return useSWR<Array<Order>, Error>(
    patientUuid && careSettingUuid
      ? `${restBaseUrl}/order?patient=${patientUuid}&careSetting=${careSettingUuid}&v=full&status=any`
      : null,
    fetchNewestFirst,
  );
}

export function getDrugOrderByUuid(orderUuid: string) {
  return openmrsFetch(`${restBaseUrl}/order/${orderUuid}?v=${drugCustomRepresentation}`);
}

// See the Urgency enum in https://github.com/openmrs/openmrs-core/blob/492dcd35b85d48730bd19da48f6db146cc882c22/api/src/main/java/org/openmrs/Order.java
export const priorityOptions: PriorityOption[] = [
  { value: 'ROUTINE', label: translateFrom(patientChartAppModuleName, 'Routine') },
  { value: 'STAT', label: translateFrom(patientChartAppModuleName, 'Stat') },
  { value: 'ON_SCHEDULED_DATE', label: translateFrom(patientChartAppModuleName, 'On scheduled date') },
];
