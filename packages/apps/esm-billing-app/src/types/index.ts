export type ServicePrice = {
  itemPriceId?: number;
  name?: string;
  price: string | number;
  paymentMode?: {
    paymentModeId?: number;
    uuid: string;
    name: string;
    description?: string;
    sortOrder?: number;
  };
  uuid: string;
};

export interface BillableService {
  uuid: string;
  name: string;
  shortName: string;
  serviceStatus: string;
  serviceType?: {
    uuid: string;
    display: string;
  };
  /** The laboratory exam that is charged with this service each time it is ordered. */
  concept?: {
    uuid: string;
    display: string;
  };
  servicePrices: Array<ServicePrice>;
}
