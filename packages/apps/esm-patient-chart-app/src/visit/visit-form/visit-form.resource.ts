import {
  type FetchResponse,
  type NewVisitPayload,
  openmrsFetch,
  restBaseUrl,
  useConnectivity,
  useVisitTypes,
  type Visit,
} from '@openmrs/esm-framework';
import {
  type amPm,
  ACCREDITATION_CHECKED_AT_PERSON_ATTRIBUTE_TYPE_UUID,
  ACCREDITATION_STATUS_PERSON_ATTRIBUTE_TYPE_UUID,
  FINANCIADOR_VISIT_ATTRIBUTE_TYPE_UUID,
  hasTrustedTemporarySisCoverageEvidence,
  INSURANCE_CODE_PERSON_ATTRIBUTE_TYPE_UUID,
  INSURANCE_NUMBER_VISIT_ATTRIBUTE_TYPE_UUID,
  INSURANCE_TYPE_PERSON_ATTRIBUTE_TYPE_UUID,
  INSURANCE_VERIFICATION_METHOD_PERSON_ATTRIBUTE_TYPE_UUID,
  isInsuranceCodeAllowed,
  isTemporarySisAffiliationCode,
  normalizeFinanciadorConceptUuid,
  normalizeTemporarySisAffiliationCode,
  type PersonInsurance,
  type PatientIdentifierInput,
  type PatientIdentifierReference,
  SELF_FINANCED_CONCEPT_UUID,
  SIS_ACCREDITATION_CHECKED_AT_VISIT_ATTRIBUTE_TYPE_UUID,
  SIS_ACCREDITATION_STATUS_VISIT_ATTRIBUTE_TYPE_UUID,
  SIS_CONCEPT_UUID,
  SIS_TEMPORARY_AFFILIATION_PATIENT_IDENTIFIER_TYPE_UUID,
} from '@openmrs/esm-patient-common-lib';
import { useMemo, useState } from 'react';
import useSWR from 'swr';

import { useOfflineVisitType } from '../hooks/useOfflineVisitType';
import { normalizeVisitProvenance } from './visit-provenance.resource';

const addressExtensionUrl = 'http://openmrs.org/fhir/StructureDefinition/address';
const birthAddressMarkerField = 'address15';
const birthAddressMarker = 'SIHSALUS_BIRTH_ADDRESS';
const defaultAddressFieldsForVisitAttribute = ['cityVillage', 'countyDistrict', 'stateProvince', 'address1', 'country'];

export const VISIT_PERSISTENCE_CORRELATION_CONFLICT = 'VISIT_PERSISTENCE_CORRELATION_CONFLICT';

export interface VisitPersistenceCorrelation {
  attributeType: string;
  value: string;
}

interface CorrelatedVisitAttribute {
  attributeType?: { uuid?: string };
  value?: unknown;
}

function getAttributeValue(value: unknown) {
  if (typeof value === 'string' || typeof value === 'number') {
    return String(value).trim();
  }

  if (value && typeof value === 'object' && 'uuid' in value) {
    return String((value as { uuid?: unknown }).uuid ?? '').trim();
  }

  return '';
}

/**
 * Finds a just-created visit by an explicit, domain-unique correlation
 * attribute. This is intentionally not a patient/time heuristic.
 */
export async function reconcileVisitCreation(
  patientUuid: string,
  payload: NewVisitPayload,
  correlation: VisitPersistenceCorrelation,
) {
  const pageSize = 100;
  const visitsByUuid = new Map<string, Visit>();

  for (let startIndex = 0; ; startIndex += pageSize) {
    const searchParams = new URLSearchParams({
      patient: patientUuid,
      includeInactive: 'true',
      limit: String(pageSize),
      startIndex: String(startIndex),
      v: 'custom:(uuid,patient:(uuid),visitType:(uuid,display),location:(uuid,display),startDatetime,stopDatetime,attributes:(uuid,value,attributeType:(uuid)))',
    });
    const response = await openmrsFetch<{ results?: Array<Visit> }>(`${restBaseUrl}/visit?${searchParams.toString()}`);
    const page = response.data?.results ?? [];
    let newVisitCount = 0;

    for (const visit of page) {
      if (!visitsByUuid.has(visit.uuid)) {
        visitsByUuid.set(visit.uuid, visit);
        newVisitCount += 1;
      }
    }

    if (page.length < pageSize || newVisitCount === 0) {
      break;
    }
  }

  const correlatedVisits = [...visitsByUuid.values()].filter((visit) =>
    (visit.attributes as Array<CorrelatedVisitAttribute> | undefined)?.some(
      (attribute) =>
        attribute.attributeType?.uuid === correlation.attributeType &&
        getAttributeValue(attribute.value) === correlation.value,
    ),
  );

  if (correlatedVisits.length !== 1) {
    if (correlatedVisits.length === 0) {
      return null;
    }

    throw Object.assign(new Error('More than one visit has the same persistence correlation.'), {
      code: VISIT_PERSISTENCE_CORRELATION_CONFLICT,
    });
  }

  const [visit] = correlatedVisits;
  const requestedVisitIsStopped = Boolean(payload.stopDatetime);
  const correlatedVisitIsStopped = Boolean(visit.stopDatetime);
  if (
    visit.patient?.uuid !== patientUuid ||
    visit.location?.uuid !== payload.location ||
    visit.visitType?.uuid !== payload.visitType ||
    correlatedVisitIsStopped !== requestedVisitIsStopped
  ) {
    throw Object.assign(new Error('The correlated visit does not match the visit creation request.'), {
      code: VISIT_PERSISTENCE_CORRELATION_CONFLICT,
    });
  }

  return visit;
}

export interface VisitClock {
  timestamp: number;
  receivedAt: number;
}

/** HTTP Date is second-precision; anchoring at receipt stays conservatively behind server time. */
export async function fetchVisitClock(): Promise<VisitClock> {
  const response = await openmrsFetch(`${restBaseUrl}/session`, {
    cache: 'no-store',
  });
  const timestamp = Date.parse(response.headers?.get?.('Date') ?? '');
  if (!Number.isFinite(timestamp)) {
    throw new Error('VISIT_SERVER_TIME_UNAVAILABLE');
  }
  return { timestamp, receivedAt: performance.now() };
}

export function getVisitClockNow(clock: VisitClock): Date {
  return new Date(clock.timestamp + Math.max(0, performance.now() - clock.receivedAt));
}

export function useVisitClock(isOnline: boolean) {
  const {
    data: clock,
    error,
    isLoading,
  } = useSWR<VisitClock, Error>(isOnline ? ['visit-clock', restBaseUrl] : null, fetchVisitClock, {
    revalidateOnMount: true,
    revalidateOnFocus: false,
    shouldRetryOnError: false,
  });
  return { clock, error, isLoading };
}

export type VisitFormData = {
  visitStartDate: Date;
  visitStartTime: string;
  visitStartTimeFormat: amPm;
  visitStopDate: Date;
  visitStopTime: string;
  visitStopTimeFormat: amPm;
  programType: string;
  visitType: string;
  visitLocation: {
    display?: string;
    uuid?: string;
  };
  visitAttributes: {
    [x: string]: string;
  };
};

export function sanitizeVisitTimeInput(value: string) {
  const cleanedValue = value.replace(/[^\d:]/g, '');

  if (cleanedValue.includes(':')) {
    const [rawHours = '', rawMinutes = ''] = cleanedValue.split(':');
    return `${rawHours.slice(0, 2)}:${rawMinutes.slice(0, 2)}`;
  }

  const digits = cleanedValue.slice(0, 4);

  if (digits.length === 3) {
    return `${digits.slice(0, 1)}:${digits.slice(1)}`;
  }

  if (digits.length === 4) {
    return `${digits.slice(0, 2)}:${digits.slice(2)}`;
  }

  return digits;
}

export function normalizeVisitTimeInput(value: string) {
  const sanitizedValue = sanitizeVisitTimeInput(value);
  const match = sanitizedValue.match(/^(\d{1,2}):(\d{1,2})$/);

  if (!match) {
    return sanitizedValue;
  }

  const hours = Number.parseInt(match[1], 10);
  const minutes = Number.parseInt(match[2], 10);

  if (hours < 1 || hours > 12 || minutes < 0 || minutes > 59) {
    return sanitizedValue;
  }

  return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
}

export function normalizeVisitTimeFormatInput(value: unknown): amPm | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }

  const normalizedValue = value.trim().toUpperCase();

  return normalizedValue === 'AM' || normalizedValue === 'PM' ? normalizedValue : undefined;
}

export type PatientAddressVisitAttributeDefault = {
  visitAttributeTypeUuid: string;
  addressKind?: 'residence' | 'birth' | string;
  addressFields?: Array<string>;
  separator?: string;
};

export function useConditionalVisitTypes() {
  const isOnline = useConnectivity();

  const visitTypesHook = isOnline ? useVisitTypes : useOfflineVisitType;

  return visitTypesHook();
}
export interface VisitFormCallbacks {
  kind?: 'queue-entry';
  onBeforeVisitSave?: () => boolean | Promise<boolean>;
  onVisitCreatedOrUpdated: (visit: Visit) => Promise<unknown>;
}

export interface PersonAttributeResponse {
  uuid: string;
  value:
    | string
    | {
        uuid: string;
        display: string;
      };
  attributeType: {
    uuid: string;
    format: 'org.openmrs.Concept' | string;
  };
}

export type PersonAttributeVisitAttributeDefault = {
  personAttributeTypeUuid: string;
  visitAttributeTypeUuid: string;
};

export function useVisitFormCallbacks() {
  return useState<Map<string, VisitFormCallbacks>>(new Map());
}

/**
 * Confirms that the configured visit attribute type exists on the backend. Returns
 * `false` only on a definitive 404: sending an unknown attribute type makes the
 * backend reject the whole visit, so the caller must drop the attribute instead of
 * blocking every visit creation. While loading or on transient errors it returns
 * `true` so the correlation token keeps protecting against duplicate visits.
 */
export function useVisitAttributeTypeExists(visitAttributeTypeUuid?: string) {
  const { error } = useSWR<FetchResponse<{ uuid: string }>, { response?: { status?: number } }>(
    visitAttributeTypeUuid ? `${restBaseUrl}/visitattributetype/${visitAttributeTypeUuid}?v=custom:(uuid)` : null,
    openmrsFetch,
    { shouldRetryOnError: false },
  );

  return Boolean(visitAttributeTypeUuid) && error?.response?.status !== 404;
}

export function usePersonAttributesForVisitDefaults(patientUuid?: string) {
  const { data, error, isLoading } = useSWR<FetchResponse<{ results: Array<PersonAttributeResponse> }>, Error>(
    patientUuid
      ? `${restBaseUrl}/person/${patientUuid}/attribute?v=custom:(uuid,attributeType:(uuid,format),value)`
      : null,
    openmrsFetch,
  );

  return useMemo(
    () => ({
      attributes: data?.data?.results ?? [],
      error,
      isLoading,
    }),
    [data?.data?.results, error, isLoading],
  );
}

export function getPatientIdentifierReferences(patient: fhir4.Patient | undefined): Array<PatientIdentifierReference> {
  if (!Array.isArray(patient?.identifier)) {
    return [];
  }

  return patient.identifier
    .map((identifier) => ({
      value: identifier.value?.trim() ?? '',
      identifierTypeUuid: identifier.type?.coding?.find(({ code }) => Boolean(code?.trim()))?.code?.trim() ?? null,
    }))
    .filter(({ value }) => Boolean(value));
}

/**
 * Enforces the coverage contract immediately before persistence. This is
 * intentionally based on the payer selected for this visit, not only on the
 * person's affiliation defaults.
 */
export function sanitizeVisitCoverageAttributes(
  attributes: Record<string, string>,
  patientIdentifiers: ReadonlyArray<PatientIdentifierInput> = [],
  financiadorIsConfigured = true,
  sisTemporaryAffiliationPatientIdentifierTypeUuid = SIS_TEMPORARY_AFFILIATION_PATIENT_IDENTIFIER_TYPE_UUID,
  temporarySisCoverageEvidence?: PersonInsurance,
) {
  const sanitizedAttributes = { ...attributes };
  const rawFinanciador = sanitizedAttributes[FINANCIADOR_VISIT_ATTRIBUTE_TYPE_UUID];
  const financiador = normalizeFinanciadorConceptUuid(rawFinanciador || null);

  if (financiador) {
    sanitizedAttributes[FINANCIADOR_VISIT_ATTRIBUTE_TYPE_UUID] = financiador;
  }

  const isSis = financiador === SIS_CONCEPT_UUID;
  const isSelfFinanced = financiador === SELF_FINANCED_CONCEPT_UUID;
  const insuranceNumber = sanitizedAttributes[INSURANCE_NUMBER_VISIT_ATTRIBUTE_TYPE_UUID];
  const temporaryInsuranceCode = normalizeTemporarySisAffiliationCode(insuranceNumber);
  const evidenceInsuranceCode = normalizeTemporarySisAffiliationCode(temporarySisCoverageEvidence?.insuranceCode);
  const temporaryCoverageHasTrustedEvidence = Boolean(
    temporaryInsuranceCode &&
      temporaryInsuranceCode === evidenceInsuranceCode &&
      temporarySisCoverageEvidence &&
      hasTrustedTemporarySisCoverageEvidence(temporarySisCoverageEvidence),
  );
  const insuranceNumberIsBlockedIdentifier =
    !isInsuranceCodeAllowed(
      insuranceNumber,
      financiador,
      patientIdentifiers,
      sisTemporaryAffiliationPatientIdentifierTypeUuid,
    ) ||
    (isTemporarySisAffiliationCode(insuranceNumber) && !temporaryCoverageHasTrustedEvidence);

  if (!financiadorIsConfigured) {
    if (insuranceNumberIsBlockedIdentifier) {
      sanitizedAttributes[INSURANCE_NUMBER_VISIT_ATTRIBUTE_TYPE_UUID] = '';
    }
    return sanitizedAttributes;
  }

  if (!financiador || isSelfFinanced || insuranceNumberIsBlockedIdentifier) {
    sanitizedAttributes[INSURANCE_NUMBER_VISIT_ATTRIBUTE_TYPE_UUID] = '';
  }

  if (!isSis) {
    sanitizedAttributes[SIS_ACCREDITATION_STATUS_VISIT_ATTRIBUTE_TYPE_UUID] = '';
    sanitizedAttributes[SIS_ACCREDITATION_CHECKED_AT_VISIT_ATTRIBUTE_TYPE_UUID] = '';
  }

  return sanitizedAttributes;
}

export function getDefaultVisitAttributesFromPersonAttributes(
  patient: fhir4.Patient | undefined,
  attributes: Array<PersonAttributeResponse> = [],
  mappings: Array<PersonAttributeVisitAttributeDefault> = [],
  configuredVisitAttributeUuids = new Set<string>(),
  sisTemporaryAffiliationPatientIdentifierTypeUuid = SIS_TEMPORARY_AFFILIATION_PATIENT_IDENTIFIER_TYPE_UUID,
) {
  const patientIdentifiers = getPatientIdentifierReferences(patient);
  const personFinanciadorAttribute = attributes.find(
    ({ attributeType }) => attributeType.uuid === INSURANCE_TYPE_PERSON_ATTRIBUTE_TYPE_UUID,
  );
  const personFinanciadorValue = personFinanciadorAttribute?.value;
  const rawPersonFinanciador =
    typeof personFinanciadorValue === 'object' ? personFinanciadorValue?.uuid : personFinanciadorValue?.trim();
  const personFinanciador = normalizeFinanciadorConceptUuid(rawPersonFinanciador || null);
  const personAttributeValue = (attributeTypeUuid: string) => {
    const value = attributes.find((attribute) => attribute.attributeType.uuid === attributeTypeUuid)?.value;
    return typeof value === 'object' ? value?.uuid?.trim() : value?.trim();
  };
  const personInsurance: PersonInsurance = {
    insuranceTypeUuid: rawPersonFinanciador || null,
    insuranceCode: personAttributeValue(INSURANCE_CODE_PERSON_ATTRIBUTE_TYPE_UUID) || null,
    accreditationStatusUuid: personAttributeValue(ACCREDITATION_STATUS_PERSON_ATTRIBUTE_TYPE_UUID) || null,
    accreditationCheckedAt: personAttributeValue(ACCREDITATION_CHECKED_AT_PERSON_ATTRIBUTE_TYPE_UUID) || null,
    verificationMethod: personAttributeValue(INSURANCE_VERIFICATION_METHOD_PERSON_ATTRIBUTE_TYPE_UUID) || null,
  };

  return mappings.reduce<Record<string, string>>((defaults, { personAttributeTypeUuid, visitAttributeTypeUuid }) => {
    if (!configuredVisitAttributeUuids.has(visitAttributeTypeUuid)) {
      return defaults;
    }

    const personAttribute = attributes.find((attribute) => attribute.attributeType.uuid === personAttributeTypeUuid);
    const value = personAttribute?.value;
    const rawValue = typeof value === 'object' ? value?.uuid : value?.trim();
    const isFinanciadorMapping =
      personAttributeTypeUuid === INSURANCE_TYPE_PERSON_ATTRIBUTE_TYPE_UUID &&
      visitAttributeTypeUuid === FINANCIADOR_VISIT_ATTRIBUTE_TYPE_UUID;
    const normalizedValue = isFinanciadorMapping ? normalizeFinanciadorConceptUuid(rawValue || null) : rawValue;
    const isInsuranceNumberMapping =
      personAttributeTypeUuid === INSURANCE_CODE_PERSON_ATTRIBUTE_TYPE_UUID &&
      visitAttributeTypeUuid === INSURANCE_NUMBER_VISIT_ATTRIBUTE_TYPE_UUID;
    const insuranceNumberIsAllowed =
      !isInsuranceNumberMapping ||
      (isInsuranceCodeAllowed(
        normalizedValue,
        personFinanciador,
        patientIdentifiers,
        sisTemporaryAffiliationPatientIdentifierTypeUuid,
      ) &&
        (!isTemporarySisAffiliationCode(normalizedValue) || hasTrustedTemporarySisCoverageEvidence(personInsurance)));

    if (normalizedValue && insuranceNumberIsAllowed) {
      defaults[visitAttributeTypeUuid] = normalizedValue;
    }

    return defaults;
  }, {});
}

function getOpenmrsAddressExtensionValue(address: fhir4.Address | undefined, field: string) {
  const addressExtension = address?.extension?.find((extension) => extension.url === addressExtensionUrl);
  return addressExtension?.extension?.find((extension) => extension.url?.split('#')[1] === field)?.valueString;
}

function getAddressFieldValue(address: fhir4.Address | undefined, field: string) {
  if (!address) {
    return undefined;
  }

  switch (field) {
    case 'cityVillage':
      return address.city;
    case 'stateProvince':
      return address.state;
    case 'countyDistrict':
      return address.district;
    case 'postalCode':
      return address.postalCode;
    case 'country':
      return address.country;
    default:
      return getOpenmrsAddressExtensionValue(address, field);
  }
}

function isBirthAddress(address: fhir4.Address | undefined) {
  return getOpenmrsAddressExtensionValue(address, birthAddressMarkerField) === birthAddressMarker;
}

function getPatientAddress(patient: fhir4.Patient | undefined, addressKind: string | undefined) {
  if (addressKind === 'birth') {
    return patient?.address?.find(isBirthAddress);
  }

  return (
    patient?.address?.find((address) => address.use === 'home' && !isBirthAddress(address)) ??
    patient?.address?.find((address) => !isBirthAddress(address))
  );
}

export function getDefaultVisitAttributesFromPatientAddress(
  patient: fhir4.Patient | undefined,
  mappings: Array<PatientAddressVisitAttributeDefault> = [],
  configuredVisitAttributeUuids = new Set<string>(),
) {
  return mappings.reduce<Record<string, string>>((defaults, mapping) => {
    if (!configuredVisitAttributeUuids.has(mapping.visitAttributeTypeUuid)) {
      return defaults;
    }

    const address = getPatientAddress(patient, mapping.addressKind);
    const fields = mapping.addressFields?.length ? mapping.addressFields : defaultAddressFieldsForVisitAttribute;
    const separator = mapping.separator ?? ', ';
    const values = fields
      .map((field) => normalizeVisitProvenance(getAddressFieldValue(address, field) ?? ''))
      .filter((value, index, values) => !!value && values.indexOf(value) === index);

    if (values.length) {
      defaults[mapping.visitAttributeTypeUuid] = normalizeVisitProvenance(values.join(separator));
    }

    return defaults;
  }, {});
}

export function createVisitAttribute(visitUuid: string, attributeType: string, value: string) {
  return openmrsFetch(`${restBaseUrl}/visit/${visitUuid}/attribute`, {
    method: 'POST',
    headers: { 'Content-type': 'application/json' },
    body: { attributeType, value },
  });
}

export function updateVisitAttribute(visitUuid: string, visitAttributeUuid: string, value: string) {
  return openmrsFetch(`${restBaseUrl}/visit/${visitUuid}/attribute/${visitAttributeUuid}`, {
    method: 'POST',
    headers: { 'Content-type': 'application/json' },
    body: { value },
  });
}

export function deleteVisitAttribute(visitUuid: string, visitAttributeUuid: string) {
  return openmrsFetch(`${restBaseUrl}/visit/${visitUuid}/attribute/${visitAttributeUuid}`, {
    method: 'DELETE',
  });
}

export interface VisitAttributeSnapshot {
  uuid: string;
  value?: unknown;
  attributeType?: {
    uuid?: string;
  };
}

export async function getVisitAttributes(visitUuid: string) {
  const response = await openmrsFetch<{ attributes?: Array<VisitAttributeSnapshot> }>(
    `${restBaseUrl}/visit/${visitUuid}?v=custom:(attributes:(uuid,value,attributeType:(uuid)))`,
  );
  return response.data?.attributes ?? [];
}
