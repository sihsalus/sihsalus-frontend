import { openmrsFetch, useAppContext } from '@openmrs/esm-framework';
import dayjs from 'dayjs';
import { useMemo } from 'react';
import useSWR, { mutate as mutateSwr } from 'swr';

import { ModuleFuaRestURL } from '../constant';
import type { FuaDateFilterMode } from '../types';
import { findActiveEstado, normalizeEstadoName, setiSentStatus } from '../utils/fua-status';
import { readFuaHtml } from '../utils/safe-fua-html';

export interface FuaEstado {
  uuid: string;
  id: number;
  nombre: string;
  activo?: boolean;
}

export interface FuaRequest {
  uuid: string;
  id: number;
  visitUuid: string;
  version?: number;
  activo?: boolean;
  fuaGeneratorUuid?: string;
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
  ENVIADO: setiSentStatus,
  enviado: setiSentStatus,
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
 * The dashboard already loads /list. Reuse that snapshot for sent records because
 * /solicitudes returns only its first page by default. Other statuses stay server-filtered.
 */
export function useFuaRequests(params: Partial<UseFuaRequestsParams> = useFuaRequestsDefaultParams) {
  const { status, newOrdersOnly, excludeCanceled } = { ...useFuaRequestsDefaultParams, ...params };
  const { dateRange, dateFilterMode } = useAppContext<DateFilterContext>('fua-date-filter') ?? {
    dateRange: [dayjs().startOf('day').toDate(), new Date()],
    dateFilterMode: 'none',
  };

  const sentOnly = status && mapStatus(status) === setiSentStatus;
  const url = useMemo(() => {
    if (status && !sentOnly) {
      const queryParams: string[] = [`status=${encodeURIComponent(mapStatus(status))}`];

      return `${ModuleFuaRestURL}/solicitudes?${queryParams.join('&')}`;
    }

    return `${ModuleFuaRestURL}/list`;
  }, [sentOnly, status]);

  const { data, error, mutate, isLoading, isValidating } = useSWR<{ data: unknown }>(url, fetchFuaRequests);

  const allOrders = useMemo(() => getFuaRequestsList(data?.data), [data]);

  // newOrdersOnly: only FUAs without an assigned estado (just generated)
  const filteredOrders = (allOrders ?? []).filter((order) => {
    const isNewOrder = order?.fuaEstado === null || order?.fuaEstado === undefined;
    const isCanceled = isInactiveFua(order);
    return (
      (!sentOnly || normalizeEstadoName(order.fuaEstado?.nombre) === normalizeEstadoName(setiSentStatus)) &&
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

/** Recheck the installed cancellation status before submitting a manual action. */
export async function cancelFuaRequest(fuaId: number, comment: string, abortController: AbortController) {
  const catalogue = await openmrsFetch<unknown>(`${ModuleFuaRestURL}/estado/list/`, {
    signal: abortController.signal,
    redirect: 'error',
    rejectOnAuthFailure: true,
  });
  const cancelled = findActiveEstado(normalizeFuaEstadosPayload(catalogue.data), 'Cancelado');
  if (!cancelled) throw new Error('Missing unique cancellation state');
  const response = await openmrsFetch(`${ModuleFuaRestURL}/estado/update/${fuaId}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
    },
    signal: abortController.signal,
    body: { estadoId: cancelled.id, comentario: comment },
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

export function isInactiveFua(row: FuaRequest) {
  const state = row.fuaEstado;
  const name = normalizeEstadoName(state?.nombre);
  return row.activo === false || state?.activo === false || name === 'cancelado' || name === 'anulado';
}

// Only send the persisted identifiers and revision. The server independently validates the entire visit.
export function selectFua(row: FuaRequest) {
  const { id, uuid, visitUuid, version, fuaGeneratorUuid, fuaEstado } = row;
  const estadoId = fuaEstado?.id;
  if (
    isInactiveFua(row) ||
    ![id, version, estadoId].every((value) => Number.isSafeInteger(value) && Number(value) > 0) ||
    ![uuid, visitUuid, fuaGeneratorUuid].every((value) => typeof value === 'string' && value.trim())
  ) {
    throw Object.assign(new Error('Invalid FUA selection'), { status: 409 });
  }
  return { id, uuid, visitUuid, version, estadoId, fuaGeneratorUuid };
}

/** Confirm the same row after initiating the validated download. The module resolves the target status. */
export async function confirmFuaDownload(selection: ReturnType<typeof selectFua>) {
  const response = await openmrsFetch(`${ModuleFuaRestURL}/solicitudes/emitir`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: selection,
    redirect: 'error',
    rejectOnAuthFailure: true,
  });
  if (response.status !== 204) throw new Error('Unexpected FUA update response');
  await revalidateFuaRequestCaches();
}

/** A dedicated route prevents older modules from silently ignoring the selection. */
export async function fetchVisitFuaHtml(request: FuaRequest, signal?: AbortSignal) {
  const response = await openmrsFetch(`${ModuleFuaRestURL}/solicitudes/vista`, {
    method: 'POST',
    headers: { Accept: 'text/html', 'Content-Type': 'application/json' },
    body: selectFua(request),
    redirect: 'error',
    rejectOnAuthFailure: true,
    signal,
  });
  return readFuaHtml(response);
}

export default useFuaRequests;
