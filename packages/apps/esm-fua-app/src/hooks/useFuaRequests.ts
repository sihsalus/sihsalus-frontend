import { openmrsFetch, useAppContext } from '@openmrs/esm-framework';
import dayjs from 'dayjs';
import { useMemo } from 'react';
import useSWR, { mutate as mutateSwr } from 'swr';

import { ModuleFuaRestURL } from '../constant';
import type { FuaDateFilterMode } from '../types';
import { readFuaHtml } from '../utils/safe-fua-html';

export interface FuaEstado {
  uuid: string;
  id: number;
  nombre: string;
}

export interface FuaRequest {
  uuid: string;
  id: number;
  visitUuid: string;
  name: string;
  payload: string;
  fuaEstado?: FuaEstado | null;
  fechaCreacion: number;
  fechaActualizacion: number;
  /** Número correlativo oficial del FUA (ej: "FUA-2024-001234") */
  numeroFua?: string;
  /** Observaciones devueltas por SETI-SIS al rechazar el FUA */
  observacionesSetiSis?: string;
  /** Usuario que realizó el último cambio de estado */
  ultimoUsuario?: string;
  /** Comentario registrado al cancelar/rechazar */
  comentarioUltimoEstado?: string;
}

export interface DateFilterContext {
  dateRange: [Date, Date];
  dateFilterMode: FuaDateFilterMode;
}

const useFuaRequestsDefaultParams: UseFuaRequestsParams = {
  status: null,
  newOrdersOnly: false,
  excludeCanceled: true,
};

export interface UseFuaRequestsParams {
  status: string | null;
  newOrdersOnly: boolean;
  excludeCanceled: boolean;
}

const invalidRequestListMessage = 'Unexpected FUA request list format';

function getFuaRequestsList(payload: unknown): Array<FuaRequest> | undefined {
  const list = payload && typeof payload === 'object' && 'results' in payload ? payload.results : payload;
  return Array.isArray(list) && list.every((row) => Number.isSafeInteger(row?.id)) ? list : undefined;
}

async function fetchFuaRequests(url: string) {
  const response = await openmrsFetch<unknown>(url);
  if (!getFuaRequestsList(response.data)) {
    throw new Error(invalidRequestListMessage);
  }
  return response;
}

function normalizeFuaEstadosPayload(payload: unknown): Array<FuaEstado> {
  if (Array.isArray(payload)) {
    return payload;
  }

  if (payload && typeof payload === 'object' && 'results' in payload) {
    const results = (payload as { results?: unknown }).results;
    return Array.isArray(results) ? results : [];
  }

  return [];
}

function isDateInRange(value: number | string | null | undefined, dateRange: Array<Date>) {
  const [startDate, endDate] = dateRange;

  if (!value || !startDate || !endDate) {
    return true;
  }

  const timestamp = dayjs(value).valueOf();
  const start = dayjs(startDate).startOf('day').valueOf();
  const end = dayjs(endDate).endOf('day').valueOf();

  return timestamp >= start && timestamp <= end;
}

function matchesDateFilter(order: FuaRequest, dateRange: Array<Date>, dateFilterMode: FuaDateFilterMode) {
  if (dateFilterMode === 'none') {
    return true;
  }

  if (!dateRange || dateRange.length < 2) {
    return true;
  }

  const matchesCreatedAt = isDateInRange(order.fechaCreacion, dateRange);
  const matchesUpdatedAt = isDateInRange(order.fechaActualizacion, dateRange);

  switch (dateFilterMode) {
    case 'updated':
      return matchesUpdatedAt;
    case 'both':
      return matchesCreatedAt || matchesUpdatedAt;
    case 'created':
    default:
      return matchesCreatedAt;
  }
}

// Maps frontend status keys to the Spanish nombres stored in fua_estado table
const STATUS_NOMBRE_MAP: Record<string, string> = {
  IN_PROGRESS: 'En Proceso',
  'in-progress': 'En Proceso',
  COMPLETED: 'Completado',
  completed: 'Completado',
  DECLINED: 'Rechazado',
  declined: 'Rechazado',
  PENDIENTE: 'Pendiente',
  pendiente: 'Pendiente',
  ENVIADO: 'Enviado a SETI-SIS',
  enviado: 'Enviado a SETI-SIS',
};

function mapStatus(status: string): string {
  return STATUS_NOMBRE_MAP[status] ?? status;
}

export function revalidateFuaRequestCaches() {
  return mutateSwr((key) => typeof key === 'string' && key.startsWith(ModuleFuaRestURL), undefined, {
    revalidate: true,
  });
}

/**
 * Custom hook for retrieving FUA requests.
 *
 * - When `status` is provided: calls /solicitudes with server-side filtering
 *   (status, fechaInicio, fechaFin in yyyy-MM-dd format).
 * - When no `status`: calls /list to get all records (client-side filtering
 *   for newOrdersOnly).
 */
export function useFuaRequests(params: Partial<UseFuaRequestsParams> = useFuaRequestsDefaultParams) {
  const { status, newOrdersOnly, excludeCanceled } = { ...useFuaRequestsDefaultParams, ...params };
  const { dateRange, dateFilterMode } = useAppContext<DateFilterContext>('fua-date-filter') ?? {
    dateRange: [dayjs().startOf('day').toDate(), new Date()],
    dateFilterMode: 'none',
  };

  const url = useMemo(() => {
    if (status) {
      const queryParams: string[] = [`status=${encodeURIComponent(mapStatus(status))}`];

      return `${ModuleFuaRestURL}/solicitudes?${queryParams.join('&')}`;
    }

    return `${ModuleFuaRestURL}/list`;
  }, [status]);

  const { data, error, mutate, isLoading, isValidating } = useSWR<{ data: unknown }>(url, fetchFuaRequests);

  const allOrders = useMemo(() => getFuaRequestsList(data?.data), [data]);

  // newOrdersOnly: only FUAs without an assigned estado (just generated)
  const filteredOrders = (allOrders ?? []).filter((order) => {
    const isNewOrder = order?.fuaEstado === null || order?.fuaEstado === undefined;
    const isCanceled = order?.fuaEstado?.nombre === 'Cancelado';
    return (
      (!newOrdersOnly || isNewOrder) &&
      (!excludeCanceled || !isCanceled) &&
      matchesDateFilter(order, dateRange, dateFilterMode)
    );
  });

  return {
    fuaOrders: filteredOrders,
    hasLoadedRequests: allOrders !== undefined,
    isLoading,
    isError:
      error ?? (data !== undefined && allOrders === undefined ? new Error(invalidRequestListMessage) : undefined),
    mutate,
    isValidating,
  };
}

export function useFuaEstados() {
  const { data, error, mutate, isLoading, isValidating } = useSWR<{ data: Array<FuaEstado> }>(
    `${ModuleFuaRestURL}/estado/list/`,
    openmrsFetch,
  );

  return {
    estados: normalizeFuaEstadosPayload(data?.data),
    isLoading,
    isError: error,
    mutate,
    isValidating,
  };
}

/**
 * Update the estado of a FUA.
 * OMOD endpoint: PUT /module/fua/estado/update/{fuaId}
 */
export async function setFuaEstado(fuaId: number, estadoId: number, abortController: AbortController) {
  const response = await openmrsFetch(`${ModuleFuaRestURL}/estado/update/${fuaId}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
    },
    signal: abortController.signal,
    body: { estadoId },
  });

  await revalidateFuaRequestCaches();
  return response;
}

/**
 * Cancel a FUA.
 * Uses estadoId=6 (CANCELADO) which requires the OMOD to have that estado defined.
 * Falls back semantics: if the OMOD doesn't support id=6, the server will return an error.
 */
export async function cancelFuaRequest(fuaId: number, comment: string, abortController: AbortController) {
  const CANCELADO_ID = 6;
  const response = await openmrsFetch(`${ModuleFuaRestURL}/estado/update/${fuaId}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
    },
    signal: abortController.signal,
    body: { estadoId: CANCELADO_ID, comentario: comment },
  });

  await revalidateFuaRequestCaches();
  return response;
}

/**
 * Fetch all FUAs for a specific patient.
 * OMOD endpoint: GET /ws/module/fua/patient/{patientUuid}
 */
export function useFuasByPatient(patientUuid: string | null | undefined, basePath = ModuleFuaRestURL) {
  const url = patientUuid ? `${basePath}/patient/${encodeURIComponent(patientUuid)}` : null;
  const { data, error, mutate, isLoading } = useSWR<{ data: unknown }>(url, fetchFuaRequests);
  return {
    fuaOrders: getFuaRequestsList(data?.data) ?? [],
    isLoading,
    isError: error,
    mutate,
  };
}

/** Read an existing form through the OpenMRS session. Rendering does not change its status. */
export async function fetchVisitFuaHtml(visitUuid: string, signal?: AbortSignal) {
  const response = await openmrsFetch(`${ModuleFuaRestURL}/RenderFUA/${encodeURIComponent(visitUuid)}`, {
    method: 'POST',
    headers: { Accept: 'text/html' },
    redirect: 'error',
    rejectOnAuthFailure: true,
    signal,
  });
  return readFuaHtml(response);
}

export default useFuaRequests;
