import { type Order as FrameworkOrder, type OrderUrgency } from '@openmrs/esm-framework';

type FrameworkFulfillerStatus = FrameworkOrder['fulfillerStatus'];
export type FulfillerStatus = FrameworkFulfillerStatus | 'DRAFT' | null;

export type Order = Omit<FrameworkOrder, 'encounter' | 'fulfillerStatus' | 'fulfillerComment'> & {
  encounter?: FrameworkOrder['encounter'] & {
    visit?: {
      uuid?: string;
    };
  };
  fulfillerStatus?: FulfillerStatus;
  fulfillerComment?: string | null;
};

export type WorklistOrder = FrameworkOrder & {
  /** When it was due, for an order that is still pending from the days before the chosen dates. */
  pendingSince?: Date;
};

export interface FlattenedOrder {
  id: string;
  patientUuid: string;
  orderNumber: string;
  display: string;
  dateActivated: string;
  fulfillerStatus: FulfillerStatus;
  urgency: OrderUrgency;
  orderer?: string;
  instructions?: string;
  fulfillerComment?: string;
  conceptUuid?: string;
  scheduledDate?: string;
}

export interface GroupedOrders {
  patientUuid: string;
  patientId?: string;
  patientName?: string;
  patientAge?: string;
  patientDob?: string;
  patientSex?: string;
  visitUuids: Array<string>;
  totalOrders: number;
  pendingSince?: Date;
  orders: Array<FlattenedOrder>;
  originalOrders: Array<Order>;
}

export type DateFilterContext = {
  dateRange: [Date, Date];
  setDateRange: (dateRange: [Date, Date]) => void;
  /** Also list the orders that are still pending from the days before the range. */
  includePrevious: boolean;
  setIncludePrevious: (includePrevious: boolean) => void;
};
