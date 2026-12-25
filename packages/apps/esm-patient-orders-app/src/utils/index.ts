import {
  type Order,
  type OrderAction,
  type OrderBasketItem,
  splitOrderPriority,
} from '@openmrs/esm-patient-common-lib';
import { configSchema, type PriorityConfig } from '../config-schema';

/**
 * Enables a comparison of arbitrary values with support for undefined/null.
 * Requires the `<` and `>` operators to return something reasonable for the provided values.
 */
export function compare<T>(x?: T, y?: T) {
  if (x === undefined && y === undefined) {
    return 0;
  } else if (x === undefined) {
    return -1;
  } else if (y === undefined) {
    return 1;
  } else if (x < y) {
    return -1;
  } else if (x > y) {
    return 1;
  } else {
    return 0;
  }
}

/**
 * Finds the institutional priority of an order. An order saved without one only keeps the core
 * urgency, which several priorities share: the least urgent of them never exaggerates it.
 */
export function getPriorityConfig(
  priorityConfigs: Array<PriorityConfig> | undefined,
  urgency?: string | null,
): PriorityConfig | undefined {
  const value = urgency?.toLowerCase();
  return (
    priorityConfigs?.find((priority) => priority.conceptUuid.toLowerCase() === value) ??
    priorityConfigs?.filter((priority) => priority.urgency.toLowerCase() === value).at(-1)
  );
}

/** What was asked for. The server writes before a medication what was done with it, for example "(NEW)". */
export function getOrderName({ display }: Pick<Order, 'display'>): string {
  return display.replace(/^\([A-Z]+\) /, '');
}

/**
 * Builds medication order object from the given order object
 */
export function buildMedicationOrder(order: Order, action?: OrderAction) {
  return {
    uuid: order.uuid,
    display: order.drug?.display,
    previousOrder: action !== 'NEW' ? order.uuid : null,
    action: action,
    urgency: order.urgency,
    urgencyCode: order.urgency,
    scheduledDate: order.scheduledDate ? new Date(order.scheduledDate) : undefined,
    drug: order.drug,
    dosage: order.dose,
    unit: {
      value: order.doseUnits?.display,
      valueCoded: order.doseUnits?.uuid,
    },
    frequency: {
      valueCoded: order.frequency?.uuid,
      value: order.frequency?.display,
    },
    route: {
      valueCoded: order.route?.uuid,
      value: order.route?.display,
    },
    commonMedicationName: order.drug?.display,
    isFreeTextDosage: order.dosingType === 'org.openmrs.FreeTextDosingInstructions',
    freeTextDosage: order.dosingType === 'org.openmrs.FreeTextDosingInstructions' ? order.dosingInstructions : '',
    patientInstructions: order.dosingType !== 'org.openmrs.FreeTextDosingInstructions' ? order.dosingInstructions : '',
    asNeeded: order.asNeeded,
    asNeededCondition: order.asNeededCondition,
    startDate: action === 'DISCONTINUE' ? order.dateActivated : new Date(),
    startDateIsExplicit: action === 'DISCONTINUE',
    duration: order.duration,
    durationUnit: order.durationUnits
      ? {
          valueCoded: order.durationUnits.uuid,
          value: order.durationUnits.display,
        }
      : null,
    pillsDispensed: order.quantity,
    numRefills: order.numRefills,
    indication: order.orderReasonNonCoded,
    orderer: order.orderer.uuid,
    careSetting: order.careSetting.uuid,
    quantityUnits: {
      value: order.quantityUnits?.display,
      valueCoded: order.quantityUnits?.uuid,
    },
    encounterUuid: order.encounter?.uuid,
    visit: order.encounter?.visit,
  };
}

/**
 * Builds lab order object from the given order object
 */
export function buildLabOrder(order: Order, action?: OrderAction) {
  const priorityMatch = order.instructions?.match(/\|\|priorityUuid:([a-fA-F0-9-]+)\|\|/);
  const cleanInstructions = order.instructions
    ? order.instructions.replace(/\s*\|\|priorityUuid:[a-fA-F0-9-]+\|\|/g, '').trim()
    : '';

  const priorityUuid = priorityMatch ? priorityMatch[1].toLowerCase() : null;
  const matchedPriority = configSchema.priorityConfigs._default.find(
    (p) => p.conceptUuid.toLowerCase() === priorityUuid || p.conceptUuid.toLowerCase() === order.urgency?.toLowerCase(),
  );
  const urgency = priorityMatch ? priorityMatch[1] : order.urgency;
  const urgencyCode = matchedPriority ? matchedPriority.urgency : (order.urgency as string);

  return {
    action: action,
    display: order.display,
    previousOrder: action !== 'NEW' ? order.uuid : null,
    orderer: order.orderer.uuid,
    careSetting: order.careSetting.uuid,
    instructions: cleanInstructions,
    urgency: urgency,
    urgencyCode: urgencyCode,
    accessionNumber: order.accessionNumber,
    testType: {
      label: order.concept.display,
      conceptUuid: order.concept.uuid,
    },
    orderNumber: order.orderNumber,
    concept: order.concept,
    orderType: order.orderType.uuid,
    specimenSource: null,
    scheduledDate: order.scheduledDate ? new Date(order.scheduledDate) : null,
  };
}

/**
 * Builds general order object from the given order object
 */
export function buildGeneralOrder(order: Order, action?: OrderAction): OrderBasketItem {
  // The urgency that core stored is the one to send again. The institutional priority travels in the instructions.
  const { instructions, priorityUuid } = splitOrderPriority(order.instructions);

  return {
    action: action,
    display: order.display,
    previousOrder: action !== 'NEW' ? order.uuid : null,
    orderer: order.orderer.uuid,
    careSetting: order.careSetting.uuid,
    instructions,
    orderReasonNonCoded: order.orderReasonNonCoded ?? undefined,
    urgency: priorityUuid ?? order.urgency,
    urgencyCode: order.urgency,
    accessionNumber: order.accessionNumber,
    concept: order.concept,
    orderNumber: order.orderNumber,
    orderType: order.orderType.uuid,
    scheduledDate: order.scheduledDate ? new Date(order.scheduledDate) : null,
  };
}
