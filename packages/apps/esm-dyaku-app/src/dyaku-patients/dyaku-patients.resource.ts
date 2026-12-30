import { omrsOfflineCachingStrategyHttpHeaderName, openmrsFetch, useConfig } from '@openmrs/esm-framework';
import useSWR from 'swr';

import type { ConfigObject } from '../config-schema';

import {
  type DemographicField,
  type Demographics,
  getMissingToRegister,
  readMinsaDemographics,
  splitGivenNames,
} from './demographics';
import { type DyakuPatient, type LocalName, type LocalPatient, namePartKeys } from './dyaku-patients.types';

/** OID del sistema de identificación DNI en Perú (Dyaku/RENHICE FHIR) */
const DNI_SYSTEM = 'urn:oid:2.16.840.1.113883.3.9143.2.1.5';
const DNI_TYPE_SYSTEM = 'https://www.gob.pe/minsa/RENHICE/fhir/CodeSystem/IdspersonaPeru';
const REQUEST_TIMEOUT_MS = 20_000;

interface DyakuPatientsResponse {
  resourceType: 'Bundle';
  type: 'searchset';
  entry?: Array<{ resource: DyakuPatient }>;
}

interface DyakuPatientsSearch {
  patients: Array<DyakuPatient>;
  /** MINSA has records with that number, but none of them identifies it as a DNI. */
  hasOnlyOtherDocuments: boolean;
}

export type DyakuProblem =
  | 'syncIdentityInvalid'
  | 'syncIdentityAmbiguous'
  | 'syncInProgress'
  | 'syncLocalLookupFailed'
  | 'syncLocalRecordChanged'
  | 'syncMetadataInvalid'
  | 'syncPatientDataInvalid'
  | 'syncWriteUnconfirmed'
  | 'syncRemoteResponseInvalid'
  | 'syncImportFailed';

class DyakuSyncError extends Error {
  constructor(readonly code: DyakuProblem) {
    super(code);
  }
}

// Only controlled translation keys leave the resource layer, never remote error
// text, URLs, document numbers, names or resource IDs.
export function getDyakuProblem(error: unknown): DyakuProblem {
  return error instanceof DyakuSyncError ? error.code : 'syncImportFailed';
}

const searchOptions = {
  revalidateOnFocus: false,
  revalidateOnReconnect: false,
  shouldRetryOnError: false,
};

/** `dni` must be complete: a partial number would tell MINSA about searches for other people. */
export function useDyakuPatients(dni: string) {
  const { fhirBaseUrl } = useConfig<ConfigObject>().dyaku;
  const { data, error, isLoading, mutate } = useSWR<DyakuPatientsSearch, Error>(
    ['dyaku-patients', fhirBaseUrl, dni],
    () => fetchDyakuPatients(fhirBaseUrl, dni),
    searchOptions,
  );

  return {
    patients: data?.patients ?? [],
    hasOnlyOtherDocuments: data?.hasOnlyOtherDocuments ?? false,
    error,
    isLoading,
    mutate,
  };
}

export function useLocalPatient(dni: string) {
  const config = useConfig<ConfigObject>();
  const { data, error, isLoading, mutate } = useSWR<LocalPatient | null, Error>(
    ['dyaku-local-patient', config.dyaku.dniIdentifierTypeUuid, dni],
    () => findLocalPatient(dni, config.dyaku.dniIdentifierTypeUuid),
    searchOptions,
  );

  return { localPatient: data ?? null, error, isLoading, mutate };
}

export async function fetchDyakuPatients(fhirBaseUrl: string, dni: string): Promise<DyakuPatientsSearch> {
  if (!isPeruvianDni(dni)) {
    throw new DyakuSyncError('syncIdentityInvalid');
  }

  // Without a system, because MINSA receives the DNI under more than one. Each
  // record must still prove that the number is a DNI.
  const query = new URLSearchParams({ identifier: dni, _count: '50' });
  const response = await fetch(`${fhirBaseUrl}/Patient?${query}`, {
    headers: { Accept: 'application/fhir+json' },
    mode: 'cors',
    cache: 'no-store',
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new DyakuSyncError('syncRemoteResponseInvalid');
  }

  const data: DyakuPatientsResponse = await response.json();
  if (
    data?.resourceType !== 'Bundle' ||
    data.type !== 'searchset' ||
    (data.entry !== undefined &&
      (!Array.isArray(data.entry) || data.entry.some((entry) => !isPatientResource(entry?.resource))))
  ) {
    throw new DyakuSyncError('syncRemoteResponseInvalid');
  }

  const found = data.entry?.map(({ resource }) => resource) ?? [];
  const patients = found
    .filter((patient) => getDniFromDyakuPatient(patient) === dni)
    .sort(
      (first, second) =>
        Number(first.active === false) - Number(second.active === false) ||
        (second.meta?.lastUpdated ?? '').localeCompare(first.meta?.lastUpdated ?? ''),
    );
  return { patients, hasOnlyOtherDocuments: found.length > 0 && patients.length === 0 };
}

function isPatientResource(patient: DyakuPatient): boolean {
  const optionalString = (value: unknown) => value === undefined || typeof value === 'string';
  return (
    patient?.resourceType === 'Patient' &&
    typeof patient.id === 'string' &&
    patient.id.length > 0 &&
    (patient.active === undefined || typeof patient.active === 'boolean') &&
    (patient.gender === undefined || ['male', 'female', 'other', 'unknown'].includes(patient.gender)) &&
    optionalString(patient.birthDate) &&
    optionalString(patient.meta?.lastUpdated) &&
    (patient.name === undefined ||
      (Array.isArray(patient.name) &&
        patient.name.every(
          (name) =>
            name &&
            optionalString(name.use) &&
            optionalString(name.family) &&
            (name._family?.extension === undefined ||
              (Array.isArray(name._family.extension) &&
                name._family.extension.every(
                  (extension) => extension && optionalString(extension.url) && optionalString(extension.valueString),
                ))) &&
            (name.given === undefined ||
              (Array.isArray(name.given) && name.given.every((given) => typeof given === 'string'))),
        ))) &&
    (patient.telecom === undefined ||
      (Array.isArray(patient.telecom) &&
        patient.telecom.every((item) => item && optionalString(item.system) && optionalString(item.value)))) &&
    (patient.identifier === undefined ||
      (Array.isArray(patient.identifier) &&
        patient.identifier.every(
          (identifier) =>
            identifier &&
            optionalString(identifier.system) &&
            optionalString(identifier.value) &&
            (identifier.type === undefined ||
              (identifier.type &&
                typeof identifier.type === 'object' &&
                (identifier.type.coding === undefined ||
                  (Array.isArray(identifier.type.coding) &&
                    identifier.type.coding.every(
                      (coding) => coding && optionalString(coding.system) && optionalString(coding.code),
                    ))))),
        )))
  );
}

/** Validation only. Identity values must never be silently repaired or truncated. */
export function isPeruvianDni(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9]{8}$/.test(value);
}

/** The legacy identifier OID and the official Peruvian type are explicit DNI evidence. */
export function getDniFromDyakuPatient(patient: DyakuPatient): string | null {
  if (!Array.isArray(patient.identifier)) return null;
  const values = new Set<string>();
  for (const identifier of patient.identifier) {
    if (!identifier || (identifier.type?.coding !== undefined && !Array.isArray(identifier.type.coding))) return null;
    const officialTypes = identifier.type?.coding?.filter((coding) => coding?.system === DNI_TYPE_SYSTEM) ?? [];
    const isDni = identifier?.system === DNI_SYSTEM || officialTypes.some((coding) => coding.code === '1');
    if (!isDni) continue;
    if (officialTypes.some((coding) => coding.code !== '1')) return null;
    if (!isPeruvianDni(identifier.value)) return null;
    values.add(identifier.value);
  }
  return values.size === 1 ? [...values][0] : null;
}

const freshReadOptions = {
  cache: 'no-store' as const,
  rejectOnAuthFailure: true,
  headers: { [omrsOfflineCachingStrategyHttpHeaderName]: 'network-only-or-cache-only' },
};

const localPatientRepresentation =
  'custom:(uuid,voided,identifiers:(identifier,voided,identifierType:(uuid)),' +
  `person:(gender,birthdate,preferredName:(${namePartKeys.join(',')}),attributes:(value,attributeType:(uuid))))`;

export async function findLocalPatient(identifier: string, identifierType: string): Promise<LocalPatient | null> {
  const query = new URLSearchParams({
    // Named, because with a parameter it does not know the server skips this search and finds nobody.
    s: 'patientByIdentifier',
    identifier,
    v: localPatientRepresentation,
    // A unique URL also prevents an offline service-worker cache hit from
    // establishing that a patient does not exist. Same pattern as registration.
    _dyakuIdentityCheck: globalThis.crypto.randomUUID(),
  });
  try {
    const response = await openmrsFetch<{
      results: LocalPatient[];
      links?: Array<{ rel: string }>;
    }>(`/ws/rest/v1/patient?${query}`, freshReadOptions);
    if (
      response.ok !== true ||
      !Array.isArray(response.data?.results) ||
      (response.data.links !== undefined &&
        (!Array.isArray(response.data.links) || response.data.links.some((link) => link?.rel === 'next')))
    ) {
      throw new DyakuSyncError('syncLocalLookupFailed');
    }
    const patients = response.data.results;
    if (patients.length === 0) return null;
    // Do not guess among duplicates, fuzzy results, voided patients, malformed
    // data or identifiers of another type, even when the server returned them.
    const [patient] = patients;
    if (
      patients.length !== 1 ||
      typeof patient?.uuid !== 'string' ||
      !patient.uuid.trim() ||
      patient.voided !== false ||
      !Array.isArray(patient.identifiers) ||
      !patient.identifiers.some(
        (id) => id?.voided === false && id.identifier === identifier && id.identifierType?.uuid === identifierType,
      )
    ) {
      throw new DyakuSyncError('syncIdentityAmbiguous');
    }
    // Without the name's uuid an update would add a second name instead of correcting it.
    if (
      typeof patient.person?.preferredName?.uuid !== 'string' ||
      !patient.person.preferredName.uuid ||
      !Array.isArray(patient.person.attributes)
    ) {
      throw new DyakuSyncError('syncLocalLookupFailed');
    }
    return patient;
  } catch (error) {
    if (error instanceof DyakuSyncError) throw error;
    throw new DyakuSyncError('syncLocalLookupFailed');
  }
}

function buildAttributes({ email, phone }: Partial<Demographics>, config: ConfigObject) {
  return [
    { attributeType: config.dyaku.emailAttributeTypeUuid, value: email },
    { attributeType: config.dyaku.phoneAttributeTypeUuid, value: phone },
  ].filter(({ value }) => value);
}

function buildNewPerson(minsa: Demographics, config: ConfigObject): Record<string, unknown> {
  if (getMissingToRegister(minsa).length) {
    throw new DyakuSyncError('syncPatientDataInvalid');
  }
  return {
    names: [
      {
        ...splitGivenNames(minsa.givenNames),
        familyName: minsa.familyName,
        familyName2: minsa.familyName2,
        preferred: true,
      },
    ],
    gender: minsa.gender,
    birthdate: minsa.birthdate,
    birthdateEstimated: false,
    attributes: buildAttributes(minsa, config),
  };
}

/** Sends only the chosen values; OpenMRS keeps every value that is absent from the update. */
function buildPersonUpdate(
  minsa: Demographics,
  localName: LocalName,
  fields: ReadonlyArray<DemographicField>,
  config: ConfigObject,
): Record<string, unknown> {
  const chosen: Partial<Demographics> = Object.fromEntries(
    fields.filter((field) => minsa[field]).map((field) => [field, minsa[field]]),
  );
  const person: Record<string, unknown> = {};

  if (chosen.familyName || chosen.familyName2 || chosen.givenNames) {
    // The server replaces the whole name, so the parts that do not change go too.
    const name: Record<string, unknown> = {
      ...Object.fromEntries(namePartKeys.filter((key) => localName[key]).map((key) => [key, localName[key]])),
      preferred: true,
    };
    if (chosen.familyName) name.familyName = chosen.familyName;
    if (chosen.familyName2) name.familyName2 = chosen.familyName2;
    if (chosen.givenNames) Object.assign(name, splitGivenNames(chosen.givenNames));
    person.names = [name];
  }
  if (chosen.gender) person.gender = chosen.gender;
  if (chosen.birthdate) {
    person.birthdate = chosen.birthdate;
    person.birthdateEstimated = false;
  }
  const attributes = buildAttributes(chosen, config);
  if (attributes.length) person.attributes = attributes;
  return person;
}

async function identifierLocation(identifierType: string, configuredLocation: string): Promise<{ location?: string }> {
  const response = await openmrsFetch<{ uuid: string; retired: boolean; locationBehavior: string }>(
    `/ws/rest/v1/patientidentifiertype/${encodeURIComponent(identifierType)}?v=full`,
    freshReadOptions,
  );
  if (response.ok !== true || response.data?.uuid !== identifierType || response.data.retired !== false) {
    throw new DyakuSyncError('syncMetadataInvalid');
  }
  if (response.data.locationBehavior === 'NOT_USED') return {};
  if (response.data.locationBehavior !== 'REQUIRED' || !configuredLocation) {
    throw new DyakuSyncError('syncMetadataInvalid');
  }
  const location = await openmrsFetch<{ uuid: string; retired: boolean }>(
    `/ws/rest/v1/location/${encodeURIComponent(configuredLocation)}?v=default`,
    freshReadOptions,
  );
  if (location.ok !== true || location.data?.uuid !== configuredLocation || location.data.retired !== false) {
    throw new DyakuSyncError('syncMetadataInvalid');
  }
  return { location: configuredLocation };
}

async function createPatientInOpenMRS(person: Record<string, unknown>, dni: string, config: ConfigObject) {
  const { identifierSourceUuid, dniIdentifierTypeUuid, hscIdentifierTypeUuid, defaultLocationUuid } = config.dyaku;
  const [hceLocation, dniLocation] = await Promise.all([
    identifierLocation(hscIdentifierTypeUuid, defaultLocationUuid),
    identifierLocation(dniIdentifierTypeUuid, defaultLocationUuid),
  ]);
  const response = await openmrsFetch<{ identifier: string }>(
    `/ws/rest/v1/idgen/identifiersource/${encodeURIComponent(identifierSourceUuid)}/identifier`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: {}, rejectOnAuthFailure: true },
  );
  if (response.ok !== true || typeof response.data?.identifier !== 'string' || !response.data.identifier.trim()) {
    throw new DyakuSyncError('syncWriteUnconfirmed');
  }
  await savePatient({
    person,
    identifiers: [
      { identifier: response.data.identifier, identifierType: hscIdentifierTypeUuid, preferred: true, ...hceLocation },
      { identifier: dni, identifierType: dniIdentifierTypeUuid, preferred: false, ...dniLocation },
    ],
  });
}

async function savePatient(body: Record<string, unknown>, uuid?: string): Promise<void> {
  try {
    const response = await openmrsFetch<{ uuid: string }>(
      `/ws/rest/v1/patient${uuid ? `/${encodeURIComponent(uuid)}` : ''}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        rejectOnAuthFailure: true,
      },
    );
    if (
      response.ok !== true ||
      typeof response.data?.uuid !== 'string' ||
      !response.data.uuid ||
      (uuid && response.data.uuid !== uuid)
    ) {
      throw new DyakuSyncError('syncWriteUnconfirmed');
    }
  } catch {
    // A failed response does not prove the write was rolled back. Never retry
    // automatically; the next user attempt must repeat the fresh identity check.
    throw new DyakuSyncError('syncWriteUnconfirmed');
  }
}

// In-memory only: concurrent buttons in this browser must not race the same DNI.
// Uniqueness across different clients remains the backend's responsibility.
const savingDnis = new Set<string>();

async function saveWithFreshIdentity(
  patient: DyakuPatient,
  config: ConfigObject,
  save: (dni: string, localPatient: LocalPatient | null) => Promise<void>,
): Promise<void> {
  if (!isPatientResource(patient)) throw new DyakuSyncError('syncRemoteResponseInvalid');
  const dni = getDniFromDyakuPatient(patient);
  if (patient.active === false || !dni) {
    throw new DyakuSyncError('syncIdentityInvalid');
  }
  if (savingDnis.has(dni)) throw new DyakuSyncError('syncInProgress');
  savingDnis.add(dni);
  try {
    await save(dni, await findLocalPatient(dni, config.dyaku.dniIdentifierTypeUuid));
  } finally {
    savingDnis.delete(dni);
  }
}

/** Creates the local record of a patient that nobody registered since it was shown as absent. */
export function registerDyakuPatient(patient: DyakuPatient, config: ConfigObject): Promise<void> {
  return saveWithFreshIdentity(patient, config, async (dni, localPatient) => {
    if (localPatient) throw new DyakuSyncError('syncLocalRecordChanged');
    await createPatientInOpenMRS(buildNewPerson(readMinsaDemographics(patient), config), dni, config);
  });
}

/** Replaces the chosen fields of the same local record that the user compared. */
export function updateFromDyakuPatient(
  patient: DyakuPatient,
  localPatientUuid: string,
  fields: ReadonlyArray<DemographicField>,
  config: ConfigObject,
): Promise<void> {
  return saveWithFreshIdentity(patient, config, async (_dni, localPatient) => {
    if (localPatient?.uuid !== localPatientUuid) throw new DyakuSyncError('syncLocalRecordChanged');
    const minsa = readMinsaDemographics(patient);
    const person = buildPersonUpdate(minsa, localPatient.person.preferredName, fields, config);
    if (Object.keys(person).length) await savePatient({ person }, localPatient.uuid);
  });
}
