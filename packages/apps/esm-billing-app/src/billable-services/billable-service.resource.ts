import { type FetchResponse, openmrsFetch, restBaseUrl, useConfig, useOpenmrsFetchAll } from '@openmrs/esm-framework';
import { useState } from 'react';
import useSWR from 'swr';
import { type BillingConfig } from '../config-schema';
import { apiBasePath } from '../constants';
import { type BillableService } from '../types';

export interface PaymentMethod {
  description?: string | null;
  name: string;
  uuid: string;
}

export interface CashPoint {
  description?: string | null;
  location?: Place | null;
  name: string;
  uuid: string;
}

interface Place {
  display: string;
  uuid: string;
}

/** The limits of the server, which refuses anything longer. */
export const nameLength = 255;
export const descriptionLength = 1024;

const servicesUrl = `${apiBasePath}billableService?v=custom:(uuid,name,shortName,serviceStatus,concept:(uuid,display),serviceType:(uuid,display),servicePrices:(uuid,name,price,paymentMode:(uuid,name)))`;
const cashPointsUrl = `${apiBasePath}cashPoint?v=custom:(uuid,name,description,location:(uuid,display))`;
const paymentMethodsUrl = `${apiBasePath}paymentMode?v=custom:(uuid,name,description)`;
const placesUrl = `${restBaseUrl}/location?v=custom:(uuid,display)`;

const sortByName = <Item>(items: Array<Item>, getName: (item: Item) => string) =>
  [...items].sort((first, second) =>
    getName(first).localeCompare(getName(second), undefined, { numeric: true, sensitivity: 'base' }),
  );

/** A whole list of the server in the order of its names, however many pages it takes. */
function useWholeList<Item>(url: string, getName: (item: Item) => string) {
  const { data, error, hasMore, isLoading, mutate } = useOpenmrsFetchAll<Item>(url, { partialData: true });
  const [wasWhole, setWasWhole] = useState(false);

  // The rows that are already here stay while they are read again, and if they cannot be: a form may be using them.
  const isWhole = wasWhole || (Boolean(data) && !hasMore);
  if (isWhole && !wasWhole) {
    setWasWhole(true);
  }

  return {
    data: data && isWhole ? sortByName(data, getName) : undefined,
    error,
    isLoading: isLoading || hasMore,
    refresh: () => mutate(),
  };
}

export const useBillableServices = () => useWholeList<BillableService>(servicesUrl, ({ name }) => name);
export const useCashPoints = () => useWholeList<CashPoint>(cashPointsUrl, ({ name }) => name);
export const usePaymentMethods = () => useWholeList<PaymentMethod>(paymentMethodsUrl, ({ name }) => name);
export const usePlaces = () => useWholeList<Place>(placesUrl, ({ display }) => display);

/**
 * The types that a service can have, when the configuration says which concept groups them. If they cannot be read there
 * are none, because a service can be saved without a type.
 */
export function useServiceTypes() {
  const { serviceTypes } = useConfig<BillingConfig>();
  const setUuid = serviceTypes.billableService;
  const { data, isLoading } = useSWR<FetchResponse<{ setMembers: Array<Place> }>, Error>(
    setUuid ? `${restBaseUrl}/concept/${setUuid}?v=custom:(setMembers:(uuid,display))` : null,
    openmrsFetch,
  );

  return { data: sortByName(data?.data?.setMembers ?? [], ({ display }) => display), isLoading };
}

export const countServicesWithMethod = (services: Array<BillableService>, methodUuid: string) =>
  services.filter(({ servicePrices }) => servicePrices.some(({ paymentMode }) => paymentMode?.uuid === methodUuid))
    .length;

const post = (path: string, body: Record<string, unknown>) =>
  openmrsFetch(`${apiBasePath}${path}`, { body, headers: { 'Content-Type': 'application/json' }, method: 'POST' });

const getPath = (resource: string, uuid?: string) => (uuid ? `${resource}/${uuid}` : resource);

interface ServiceChange {
  concept: string | null;
  name: string;
  /** The server removes the prices that are not here, and changes the ones that come with their identifier. */
  servicePrices: Array<{ name: string; paymentMode?: string; price: number; uuid?: string }>;
  serviceStatus: 'DISABLED' | 'ENABLED';
  /** Without it, the service keeps the one that it has. */
  serviceType?: string | null;
  shortName: string;
}

/** Adds a service, or changes the one with the identifier. */
export const saveBillableService = (service: ServiceChange, uuid?: string) =>
  post(uuid ? `billableService/${uuid}` : 'api/billable-service', { ...service });

export const saveCashPoint = (cashPoint: { description: string; location: string; name: string }, uuid?: string) =>
  post(getPath('cashPoint', uuid), cashPoint);

export const savePaymentMethod = (method: { description: string; name: string }, uuid?: string) =>
  post(getPath('paymentMode', uuid), method);

/** The server keeps why a cash point was removed, and refuses to do it without a reason. */
export const removeCashPoint = (uuid: string, reason: string) =>
  openmrsFetch(`${apiBasePath}cashPoint/${uuid}?reason=${encodeURIComponent(reason)}`, { method: 'DELETE' });

export const removePaymentMethod = (uuid: string) =>
  openmrsFetch(`${apiBasePath}paymentMode/${uuid}`, { method: 'DELETE' });
