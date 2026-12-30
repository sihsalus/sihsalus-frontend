import type { OpenmrsResource, Visit } from '@openmrs/esm-framework';

export interface Concept extends OpenmrsResource {
  name?: {
    display: string;
  };
  names?: Array<{
    display: string;
  }>;
  conceptClass?: {
    uuid: string;
  };
  answers?: Array<Concept>;
  setMembers?: Array<Concept>;
}
export interface Drug {
  uuid: string;
  strength: string;
  concept: Concept;
  dosageForm: OpenmrsResource;
  display: string;
}

export type OrderAction = 'NEW' | 'REVISE' | 'DISCONTINUE' | 'RENEW';

export interface ExtractedOrderErrorObject {
  message: string;
  fieldErrors: string[];
  globalErrors: string[];
}
export interface OrderErrorObject {
  responseBody?: {
    error?: {
      message?: string;
      fieldErrors?: {
        [fieldName: string]: {
          message: string;
          [key: string]: string;
        }[];
      };
      globalErrors?: string[];
    };
  };
}

export interface OrderBasketItem {
  action: OrderAction;
  display: string;
  uuid?: string;
  orderer?: string;
  careSetting?: string;
  orderError?: Error & {
    responseBody?: {
      error?: {
        code?: string;
        detail?: string;
        message?: string;
      };
    };
  };
  extractedOrderError?: ExtractedOrderErrorObject;
  isOrderIncomplete?: boolean;
  /**
   * An optional identifier from the fulfiller (e.g., lab system) for the specimen or record associated with the order.
   */
  accessionNumber?: string;
  concept?: Concept;
  instructions?: string;
  /** Why the order is requested, for example the presumptive diagnosis. */
  orderReasonNonCoded?: string;
  /**
   * UI-facing priority value. May hold a configured priority conceptUuid (see `priorityConfigs`)
   * used for display and the priority dropdown state.
   */
  urgency?: OrderUrgency;
  /**
   * Core OpenMRS urgency enum (ROUTINE | STAT | ON_SCHEDULED_DATE) resolved from the selected
   * priority at form submit. This is what gets sent in the order POST, since `Order.urgency`
   * is an enum and rejects concept UUIDs.
   */
  urgencyCode?: OrderUrgency;
  previousOrder?: string | null;
  orderType?: string;
  orderNumber?: string;
  scheduledDate?: Date;
}

export type OrderUrgency = string;

export type PriorityOption = {
  label: string;
  value: OrderUrgency;
};

export interface OrderPost {
  urgency?: OrderUrgency;
  action?: OrderAction;
  patient?: string;
  careSetting?: string;
  orderer?: string;
  encounter?: string;
  type?: string;
  concept?: string;
  dateActivated?: string;
  previousOrder?: string;
  asNeededCondition?: string;
  orderReasonNonCoded?: string;
  orderReason?: string;
  instructions?: string;
  accessionNumber?: string;
  orderType?: string;
  scheduledDate?: string;
}

export interface DrugOrderPost extends OrderPost {
  drug?: string;
  dose?: number;
  doseUnits?: string;
  route?: string;
  frequency?: string;
  asNeeded?: boolean;
  numRefills?: number;
  quantity?: number;
  quantityUnits?: string;
  duration?: number;
  durationUnits?: string;
  dosingType?: 'org.openmrs.FreeTextDosingInstructions' | 'org.openmrs.SimpleDosingInstructions';
  dosingInstructions?: string;
}

export interface TestOrderPost extends OrderPost {}

export interface PatientOrderFetchResponse {
  results: Array<Order>;
}

export interface Order {
  uuid: string;
  action: OrderAction;
  asNeeded: boolean;
  asNeededCondition?: string;
  autoExpireDate: string;
  brandName?: string;
  careSetting: OpenmrsResource;
  commentToFulfiller: string;
  concept: Concept;
  dateActivated: string;
  dateStopped?: string | null;
  dispenseAsWritten: boolean;
  dose: number;
  doseUnits: OpenmrsResource;
  dosingInstructions: string | null;
  dosingType?: 'org.openmrs.FreeTextDosingInstructions' | 'org.openmrs.SimpleDosingInstructions';
  drug: Drug;
  duration: number;
  durationUnits: OpenmrsResource;
  encounter: OpenmrsResource;
  frequency: OpenmrsResource;
  instructions?: string | null;
  numRefills: number;
  orderNumber: string;
  orderReason: string | null;
  orderReasonNonCoded: string | null;
  orderType: {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    conceptClasses: Array<unknown>;
    description: string;
    display: string;
    name: string;
    parent: string | null;
    retired: boolean;
    uuid: string;
  };
  orderer: {
    display: string;
    person: {
      display: string;
    };
    uuid: string;
  };
  patient: OpenmrsResource;
  previousOrder: { uuid: string; type: string; display: string } | null;
  quantity: number;
  quantityUnits: OpenmrsResource;
  route: OpenmrsResource;
  scheduleDate: null;
  urgency: OrderUrgency;

  // additional properties
  accessionNumber: string;
  scheduledDate: string;
  display: string;
  auditInfo: {
    creator: {
      uuid: string;
      display: string;
    };
    dateCreated: string;
    changedBy: string;
    dateChanged: string;
  };
  fulfillerStatus: 'RECEIVED' | 'IN_PROGRESS' | 'EXCEPTION' | 'ON_HOLD' | 'DECLINED' | 'COMPLETED' | 'DISCONINTUED';
  fulfillerComment: string;
  specimenSource: string;
  laterality: string;
  clinicalHistory: string;
  numberOfRepeats: string;
  type: string;
}

export interface OrderTypeFetchResponse {
  results: Array<OrderType>;
}

export interface OrderType {
  uuid: string;
  display: string;
  name: string;
  retired: boolean;
  description: string;
}

export type FulfillerStatus = 'EXCEPTION' | 'RECEIVED' | 'COMPLETED' | 'IN_PROGRESS' | 'ON_HOLD' | 'DECLINED';

export type PostDataPrepFunction = (
  order: OrderBasketItem,
  patientUuid: string,
  encounterUuid: string | null,
  orderingProviderUuid?: string,
) => OrderPost;

interface CommonMedicationProps {
  value: string;
  default?: boolean;
}

export interface CommonMedicationValueCoded extends CommonMedicationProps {
  valueCoded: string;
  names?: string[];
}

export interface MedicationDosage extends Omit<CommonMedicationProps, 'value'> {
  value: number;
}

export interface MedicationFrequency extends CommonMedicationValueCoded {
  frequencyPerDay?: number | null;
}

export type MedicationRoute = CommonMedicationValueCoded;
export type MedicationInstructions = CommonMedicationProps;
export type DosingUnit = CommonMedicationValueCoded;
export type QuantityUnit = CommonMedicationValueCoded;
export type DurationUnit = CommonMedicationValueCoded;

export interface DosingInstructions {
  dose: Array<MedicationDosage>;
  units: Array<DosingUnit>;
  route: Array<MedicationRoute>;
  frequency: Array<MedicationFrequency>;
  instructions?: Array<MedicationInstructions>;
  durationUnits?: Array<DurationUnit>;
  quantityUnits?: Array<QuantityUnit>;
  asNeeded?: boolean;
  asNeededCondition?: string;
}

export interface OrderTemplate {
  type: string;
  dosingType: string;
  dosingInstructions: DosingInstructions;
}

export interface DrugOrderTemplate {
  uuid: string;
  name: string;
  drug: Drug;
  template: OrderTemplate;
}

export interface DrugOrderBasketItem extends OrderBasketItem {
  drug: Drug;
  unit: DosingUnit | null;
  commonMedicationName: string;
  dosage: number | null;
  frequency: MedicationFrequency | null;
  route: MedicationRoute | null;
  quantityUnits: QuantityUnit | null;
  patientInstructions: string | null;
  asNeeded: boolean;
  asNeededCondition: string | null;
  startDate: Date | string;
  /** False only for the unselected current-time default; older drafts retain their date. */
  startDateIsExplicit?: boolean;
  durationUnit: DurationUnit | null;
  duration: number | null;
  pillsDispensed: number | null;
  isQuantityManual?: boolean;
  numRefills: number | null;
  indication: string | null;
  isFreeTextDosage: boolean;
  freeTextDosage: string | null;
  previousOrder?: string | null;
  encounterUuid?: string | null;
  visit?: unknown;
  template?: DrugOrderTemplate;
}

export interface TestOrderBasketItem extends OrderBasketItem {
  testType: {
    label: string;
    conceptUuid: string;
  };
  orderReason?: string;
  specimenSource?: string;
}

export interface OrderBasketExtensionProps {
  patient: fhir.Patient;
  launchDrugOrderForm?(order?: DrugOrderBasketItem): void;
  launchLabOrderForm?(orderTypeUuid: string, order?: TestOrderBasketItem): void;
  launchGeneralOrderForm?(orderTypeUuid: string, order?: OrderBasketItem): void;
  visibleOrderPanels?: Array<string>;
}

export interface OrderBasketWindowProps {
  encounterUuid?: string;
  onOrderBasketSubmitted?: (encounterUuid: string, postedOrders: Array<Order>) => void;
}

export interface ExportedOrderBasketWindowProps extends OrderBasketWindowProps {
  drugOrderWorkspaceName: string;
  labOrderWorkspaceName: string;
  generalOrderWorkspaceName: string;
  patient: fhir.Patient;
  patientUuid: string;
  visitContext: Visit;
  mutateVisitContext: () => void;
  visibleOrderPanels?: Array<string>;
}
