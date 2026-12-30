import { makeUrl, openmrsFetch, restBaseUrl } from '@openmrs/esm-framework';
import {
  FINANCIADOR_VISIT_ATTRIBUTE_TYPE_UUID,
  fetchAllOrders,
  getCodedValueUuid,
  getTextValue,
  INSURANCE_NUMBER_VISIT_ATTRIBUTE_TYPE_UUID,
  type RestAttributeValue,
  SIS_ACCREDITATION_CHECKED_AT_VISIT_ATTRIBUTE_TYPE_UUID,
  SIS_ACCREDITATION_STATUS_VISIT_ATTRIBUTE_TYPE_UUID,
} from '@openmrs/esm-patient-common-lib';
import { getPreferredIdentifier } from '@openmrs/esm-utils';
import useSWR from 'swr';

import { ModuleFuaRestURL } from '../constant';
import { revalidateFuaRequestCaches } from './useFuaRequests';

export interface VisitAttributeSummary {
  uuid?: string;
  value?: RestAttributeValue;
  attributeType?: {
    uuid?: string;
  };
}

export interface VisitSummary {
  uuid?: string;
  patient?: {
    person?: {
      names?: Array<{
        display?: string;
      }>;
    };
  };
  location?: {
    display?: string;
  };
  startDatetime?: string;
  attributes?: Array<VisitAttributeSummary>;
}

function getVisitAttributeValue(visit: VisitSummary, attributeTypeUuid: string): RestAttributeValue {
  return visit.attributes?.find((attribute) => attribute.attributeType?.uuid === attributeTypeUuid)?.value;
}

/** UUID del concepto Financiador de la visita (visit attribute coded), o null si no está registrado. */
export function getVisitFinanciadorUuid(visit: VisitSummary): string | null {
  return getCodedValueUuid(getVisitAttributeValue(visit, FINANCIADOR_VISIT_ATTRIBUTE_TYPE_UUID));
}

/** Nombre legible del financiador de la visita, o null si no está registrado. */
export function getVisitFinanciadorDisplay(visit: VisitSummary): string | null {
  const value = getVisitAttributeValue(visit, FINANCIADOR_VISIT_ATTRIBUTE_TYPE_UUID);
  if (value && typeof value === 'object') {
    return value.display?.trim() || value.uuid?.trim() || null;
  }
  return typeof value === 'string' ? value.trim() || null : null;
}

/** Número de afiliación o póliza persistido en la visita, o null si el bundle está incompleto. */
export function getVisitInsuranceNumber(visit: VisitSummary): string | null {
  return getTextValue(getVisitAttributeValue(visit, INSURANCE_NUMBER_VISIT_ATTRIBUTE_TYPE_UUID));
}

/** UUID del concepto de Estado de Acreditación SIS de la visita, o null si no está registrado. */
export function getVisitAccreditationStatusUuid(visit: VisitSummary): string | null {
  return getCodedValueUuid(getVisitAttributeValue(visit, SIS_ACCREDITATION_STATUS_VISIT_ATTRIBUTE_TYPE_UUID));
}

/** Fecha/hora que prueba cuándo se consultó la acreditación SIS, o null si el bundle quedó incompleto. */
export function getVisitAccreditationCheckedAt(visit: VisitSummary): string | null {
  return getTextValue(getVisitAttributeValue(visit, SIS_ACCREDITATION_CHECKED_AT_VISIT_ATTRIBUTE_TYPE_UUID));
}

/**
 * Determina si un financiador corresponde al SIS: el concepto canónico SIS o
 * uno de los productos SIS legacy (Gratuito, Semicontributivo, Emprendedor)
 * presentes en datos existentes.
 */
export function isSisFinanciador(
  financiadorUuid: string | null,
  sisInsuranceConceptUuid: string,
  legacySisProductConceptUuids: ReadonlyArray<string>,
): boolean {
  if (!financiadorUuid) {
    return false;
  }
  return financiadorUuid === sisInsuranceConceptUuid || legacySisProductConceptUuids.includes(financiadorUuid);
}

export interface VisitPatientInfo {
  display: string;
  identifiers: Array<{
    identifier: string;
    identifierType: { display: string };
  }>;
}

export class FuaGenerationError extends Error {
  constructor(
    public readonly status: number | null,
    public readonly responseBody: unknown = null,
  ) {
    super(status ? `FUA generation failed with HTTP ${status}` : 'FUA generation request failed');
    this.name = 'FuaGenerationError';
  }
}

async function readResponseBody(response: Response): Promise<unknown> {
  try {
    const responseText = await response.text();
    if (!responseText) {
      return null;
    }

    try {
      return JSON.parse(responseText);
    } catch {
      return responseText;
    }
  } catch {
    return null;
  }
}

async function requestFuaGeneration(visitUuid: string): Promise<Response> {
  let response: Response;

  try {
    // The FUA endpoint can return 401 for domain/configuration failures. openmrsFetch
    // treats every 401 as an expired session and redirects, so handle this request locally.
    response = await window.fetch(makeUrl(`${ModuleFuaRestURL}/generateFromVisit/${encodeURIComponent(visitUuid)}`), {
      method: 'POST',
      credentials: 'same-origin',
      redirect: 'manual',
      headers: {
        Accept: 'application/json',
        'Disable-WWW-Authenticate': 'true',
      },
    });
  } catch (error) {
    throw new FuaGenerationError(null, error);
  }

  if (!response.ok) {
    throw new FuaGenerationError(response.status, await readResponseBody(response));
  }

  return response;
}

export function useVisit(visitUuid: string | null | undefined) {
  const url = visitUuid
    ? `${restBaseUrl}/visit/${visitUuid}?v=custom:(patient:(display,identifiers:(identifier,identifierType:(display))))`
    : null;

  const { data, error, isLoading } = useSWR<{ data: { patient: VisitPatientInfo } }>(url, openmrsFetch);

  const patient = data?.data?.patient ?? null;
  const patientIdentifier = getPreferredIdentifier(patient?.identifiers ?? [])?.identifier ?? null;

  return { patient, patientIdentifier, dni: patientIdentifier, isLoading, error };
}

const visitsUrl = `${restBaseUrl}/visit?v=custom:(uuid,patient:(person:(names:(display))),location:(display),startDatetime,attributes:(uuid,value,attributeType:(uuid)))`;

export function useVisits() {
  // El servidor pagina de la visita más reciente a la más antigua. Se leen todas las páginas: una
  // visita SIS cerrada sin FUA debe seguir en la lista aunque haya muchas más nuevas.
  const { data, error, isLoading, isValidating, mutate } = useSWR<Array<VisitSummary>>(
    visitsUrl,
    fetchAllOrders<VisitSummary & { uuid: string }>,
  );

  return {
    visits: data ?? [],
    // An empty array is a valid server response. Keep this signal separate so
    // consumers can distinguish cached/loaded data from an initial load error.
    hasLoadedVisits: data !== undefined,
    isLoading,
    isError: error,
    isValidating,
    mutate,
  };
}

export async function generateFuaFromVisit(visitUuid: string) {
  const response = await requestFuaGeneration(visitUuid);

  await revalidateFuaRequestCaches();
  return response;
}

export async function generateFuasFromVisits(visitUuids: Array<string>) {
  const results = await Promise.allSettled(visitUuids.map(requestFuaGeneration));

  await revalidateFuaRequestCaches();

  return {
    successful: results.filter((result) => result.status === 'fulfilled').length,
    failed: results.filter((result) => result.status === 'rejected').length,
  };
}
