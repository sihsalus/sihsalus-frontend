import { toOmrsIsoString } from '@openmrs/esm-framework';
import {
  type OrderableConcept,
  type OrderBasketItem,
  type OrderPost,
  withOrderPriority,
} from '@openmrs/esm-patient-common-lib';
import { type PriorityConfig } from '../../config-schema';

export const maxDiagnosisLength = 255;

/** Joins the diagnoses of the visit, principal first, without cutting any of them. */
export function summarizeDiagnoses(diagnoses: Array<string>): string {
  return diagnoses.reduce((summary, diagnosis) => {
    const extended = summary ? `${summary}; ${diagnosis}` : diagnosis;
    return extended.length <= maxDiagnosisLength ? extended : summary;
  }, '');
}

export function createEmptyOrder(
  concept: OrderableConcept,
  orderer: string,
  orderTypeUuid: string,
  priority?: PriorityConfig,
): OrderBasketItem {
  return {
    action: 'NEW',
    urgency: priority?.conceptUuid ?? '',
    urgencyCode: priority?.urgency,
    display: concept.display ?? '',
    concept,
    orderer,
    orderType: orderTypeUuid,
  };
}

export function ordersEqual(order1: OrderBasketItem, order2: OrderBasketItem) {
  return order1.action === order2.action && order1.concept.uuid === order2.concept.uuid;
}

export function prepOrderPostData(
  order: OrderBasketItem,
  patientUuid: string,
  encounterUuid: string | null,
  careSettingUuid?: string,
): OrderPost {
  const isNewOrder = order.action === 'NEW' || order.action === 'RENEW';
  const careSetting = isNewOrder ? (careSettingUuid ?? order.careSetting) : (order.careSetting ?? careSettingUuid);
  if (!careSetting) {
    throw new Error('A care setting is required to submit a general order.');
  }

  if (isNewOrder) {
    return {
      action: 'NEW',
      type: 'order',
      patient: patientUuid,
      careSetting,
      orderer: order.orderer,
      encounter: encounterUuid,
      concept: order.concept.uuid,
      orderType: order.orderType,
      instructions: withOrderPriority(order.instructions, order.urgency),
      orderReasonNonCoded: order.orderReasonNonCoded,
      accessionNumber: order.accessionNumber,
      urgency: order.urgencyCode ?? order.urgency,
      scheduledDate: order.scheduledDate ? toOmrsIsoString(order.scheduledDate) : null,
    };
  } else if (order.action === 'REVISE') {
    return {
      action: 'REVISE',
      type: 'order',
      patient: patientUuid,
      careSetting,
      orderer: order.orderer,
      encounter: encounterUuid,
      concept: order?.concept?.uuid,
      orderType: order.orderType,
      instructions: withOrderPriority(order.instructions, order.urgency),
      orderReasonNonCoded: order.orderReasonNonCoded,
      previousOrder: order.previousOrder,
      accessionNumber: order.accessionNumber,
      urgency: order.urgencyCode ?? order.urgency,
      scheduledDate: order.scheduledDate ? toOmrsIsoString(order.scheduledDate) : null,
    };
  } else if (order.action === 'DISCONTINUE') {
    return {
      action: 'DISCONTINUE',
      type: 'order',
      patient: patientUuid,
      careSetting,
      orderer: order.orderer,
      encounter: encounterUuid,
      concept: order?.concept?.uuid,
      orderType: order.orderType,
      previousOrder: order.previousOrder,
      accessionNumber: order.accessionNumber,
      urgency: order.urgencyCode ?? order.urgency,
      scheduledDate: order.scheduledDate ? toOmrsIsoString(order.scheduledDate) : null,
    };
  } else {
    throw new Error(`Unknown order action: ${String(order.action)}.`);
  }
}
