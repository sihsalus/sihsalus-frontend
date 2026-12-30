import { type FetchResponse, openmrsFetch, restBaseUrl, useConfig } from '@openmrs/esm-framework';
import {
  assertFreshPatientIsAlive,
  DECEASED_PATIENT_OPERATION_BLOCKED,
  PATIENT_VITAL_STATUS_UNAVAILABLE,
} from '@openmrs/esm-patient-common-lib';
import { toOmrsIsoString } from '@openmrs/esm-utils';
import dayjs from 'dayjs';
import { useCallback, useEffect } from 'react';
import useSWR, { useSWRConfig } from 'swr';
import { type Config } from '../config-schema';
import { omrsDateFormat } from '../constants';

/** This app and Colas de servicio tell each other when they change a patient, and whether the lists were read again. */
interface QueueUpdateDetail {
  queueEntriesRevalidated?: boolean;
}

/**
 * Reads again the lists that show patients of a queue, here and in Colas de servicio, and announces the
 * change as Colas de servicio does.
 */
export function useMutateEmergencyQueueEntries() {
  const { mutate } = useSWRConfig();

  const mutateEmergencyQueueEntries = useCallback(async () => {
    await mutate(
      (key) =>
        typeof key === 'string' &&
        (key.includes(`${restBaseUrl}/queue-entry`) || key.includes(`${restBaseUrl}/visit-queue-entry`)),
    );
    globalThis.dispatchEvent(
      new CustomEvent<QueueUpdateDetail>('queue-entry-updated', { detail: { queueEntriesRevalidated: true } }),
    );
  }, [mutate]);

  return { mutateEmergencyQueueEntries };
}

/** A patient in one of the queues of the emergency service. */
export interface EmergencyQueueEntry {
  uuid: string;
  patient: {
    uuid: string;
    display: string;
    person?: {
      uuid: string;
      display: string;
      gender: string;
      age: number;
      birthdate: string;
      attributes?: Array<{
        attributeType?: {
          display?: string;
        };
        value?: string | { display?: string; uuid?: string };
      }>;
    };
    identifiers?: Array<{
      uuid: string;
      display: string;
      identifier: string;
      identifierType: {
        uuid: string;
        display: string;
      };
    }>;
  };
  priority: {
    uuid: string;
    display: string;
  };
  status: {
    uuid: string;
    display: string;
  };
  queue: {
    uuid: string;
    display: string;
  };
  visit?: {
    uuid: string;
    display: string;
    visitType?: { uuid: string };
    startDatetime: string;
    encounters?: Array<{
      uuid: string;
      encounterType: { uuid: string };
      voided: boolean;
    }>;
  };
  startedAt: string;
  /** The reason for the visit and, when it applies, why a less urgent priority was chosen. */
  priorityComment?: string | null;
  providerWaitingFor?: { uuid: string; display: string } | null;
}

export interface EmergencyQueueFilters {
  locationUuid?: string;
  serviceUuid?: string;
  statusUuid?: string;
}

/** Only what the list shows: it is read again every few seconds. */
const emergencyQueueEntryRepresentation = `custom:(${[
  'uuid,startedAt,priorityComment',
  'queue:(uuid,display),status:(uuid,display),priority:(uuid,display),providerWaitingFor:(uuid,display)',
  'patient:(uuid,display,person:(uuid,display,gender,age,birthdate,attributes:(attributeType:(display),value)),identifiers:(uuid,display,identifier,identifierType:(uuid,display)))',
  'visit:(uuid,display,visitType:(uuid),startDatetime,encounters:(uuid,encounterType:(uuid),voided))',
].join(',')})`;

interface QueueEntryPage {
  links?: Array<{ rel: string; uri: string }>;
  results?: Array<EmergencyQueueEntry>;
}

function getNextPageUrl({ links }: QueueEntryPage): string | null {
  const nextPage = links?.find(({ rel }) => rel === 'next');
  if (!nextPage) return null;
  // Behind a proxy, the server may call itself by another name.
  const { origin } = globalThis.location;
  const { pathname, search } = new URL(nextPage.uri, origin);
  return `${origin}${pathname}${search}`;
}

/** Reads every page: the server gives some patients at a time, and nobody can be left out of the list. */
async function fetchAllQueueEntries(firstPageUrl: string): Promise<Array<EmergencyQueueEntry>> {
  const queueEntries: Array<EmergencyQueueEntry> = [];
  const readPages = new Set<string>();

  for (let url: string | null = firstPageUrl; url; ) {
    const { data } = await openmrsFetch<QueueEntryPage>(url, { cache: 'no-store' });
    if (!data?.results || readPages.has(url)) throw new Error('The emergency queue could not be read.');

    readPages.add(url);
    queueEntries.push(...data.results);
    url = getNextPageUrl(data);
  }
  return queueEntries;
}

/**
 * The patients who are in the emergency service, in any of its queues.
 *
 * The filters are only for whoever shows the list inside Colas de servicio, where the user chooses them.
 * They must not reach the emergency page: its list would lose patients without saying why.
 *
 * @returns The patients, or undefined until they are read for the first time. If a later reading fails,
 * they come with the error, because they may be out of date.
 */
export function useEmergencyQueueEntries({ locationUuid, serviceUuid, statusUuid }: EmergencyQueueFilters = {}) {
  const { autoRefreshInterval, emergencyLocationUuid, upssEmergencyLocationUuid } = useConfig<Config>();
  const searchParams = new URLSearchParams({
    location: locationUuid || upssEmergencyLocationUuid || emergencyLocationUuid,
    ...(serviceUuid && { service: serviceUuid }),
    ...(statusUuid && { status: statusUuid }),
    isEnded: 'false',
    v: emergencyQueueEntryRepresentation,
  });

  const { data, error, mutate } = useSWR<Array<EmergencyQueueEntry>, Error>(
    `${restBaseUrl}/queue-entry?${searchParams.toString()}`,
    fetchAllQueueEntries,
    { refreshInterval: autoRefreshInterval },
  );

  // Colas de servicio changes the same patients.
  useEffect(() => {
    const refresh = (event: Event) => {
      if ((event as CustomEvent<QueueUpdateDetail>).detail?.queueEntriesRevalidated) return;
      // The error of the reading is already in the result.
      void mutate().catch(() => undefined);
    };
    globalThis.addEventListener('queue-entry-updated', refresh);
    return () => globalThis.removeEventListener('queue-entry-updated', refresh);
  }, [mutate]);

  return { error, queueEntries: data };
}

/**
 * Create a new emergency queue entry
 * @param patientUuid - UUID of the patient
 * @param visitUuid - UUID of the visit
 * @param priorityUuid - UUID of the priority concept
 * @param statusUuid - UUID of the status concept
 * @param queueUuid - UUID of the emergency queue
 * @returns Promise with the created queue entry
 *
 * The queue module replaces the sort weight of every saved entry with the one it
 * derives from the priority, so the client neither sends nor compares it.
 */
export const EMERGENCY_QUEUE_ENTRY_CREATION_UNVERIFIED = 'EMERGENCY_QUEUE_ENTRY_CREATION_UNVERIFIED';
export const EMERGENCY_QUEUE_ENTRY_UUID_UNAVAILABLE = 'EMERGENCY_QUEUE_ENTRY_UUID_UNAVAILABLE';
export const EMERGENCY_QUEUE_ENTRY_CREATION_CONFLICT = 'EMERGENCY_QUEUE_ENTRY_CREATION_CONFLICT';
export const EMERGENCY_QUEUE_ENTRY_CREATION_AMBIGUOUS = 'EMERGENCY_QUEUE_ENTRY_CREATION_AMBIGUOUS';
export const EMERGENCY_QUEUE_ENTRY_SEARCH_STALLED = 'EMERGENCY_QUEUE_ENTRY_SEARCH_STALLED';

interface EmergencyQueueEntryCreationRequest {
  patientUuid: string;
  visitUuid: string;
  priorityUuid: string;
  statusUuid: string;
  queueUuid: string;
}

interface PendingEmergencyQueueCreation {
  signature: string;
  promise: Promise<FetchResponse<QueueEntryState>>;
}

const pendingEmergencyQueueCreations = new Map<string, PendingEmergencyQueueCreation>();

function queueEntryMatchesCreation(entry: QueueEntryState, request: EmergencyQueueEntryCreationRequest) {
  return (
    entry.patient?.uuid === request.patientUuid &&
    entry.visit?.uuid === request.visitUuid &&
    entry.queue?.uuid === request.queueUuid &&
    entry.status?.uuid === request.statusUuid &&
    entry.priority?.uuid === request.priorityUuid
  );
}

async function findActiveEmergencyQueueEntriesForVisit(
  visitUuid: string,
): Promise<FetchResponse<Array<QueueEntryState>>> {
  const pageSize = 100;
  const entriesByUuid = new Map<string, QueueEntryState>();
  let firstResponse: FetchResponse<QueueEntrySearchResponse> | null = null;

  for (let startIndex = 0; ; startIndex += pageSize) {
    const searchParams = new URLSearchParams({
      visit: visitUuid,
      isEnded: 'false',
      limit: String(pageSize),
      startIndex: String(startIndex),
      v: emergencyQueueEntryStateRepresentation,
    });
    const response = await openmrsFetch<QueueEntrySearchResponse>(
      `${restBaseUrl}/queue-entry?${searchParams.toString()}`,
    );
    firstResponse ??= response;
    const page = (response.data?.results ?? []).filter((entry) => !entry.endedAt);
    if (page.some((entry) => !entry.uuid)) {
      throw emergencyQueueEntryError(
        EMERGENCY_QUEUE_ENTRY_UUID_UNAVAILABLE,
        'An active emergency queue entry did not include a UUID.',
      );
    }
    let newEntryCount = 0;
    page.forEach((entry) => {
      if (entry.uuid && !entriesByUuid.has(entry.uuid)) {
        entriesByUuid.set(entry.uuid, entry);
        newEntryCount += 1;
      }
    });

    // More than one unique active entry already proves ambiguity; no later
    // page can restore the one-active-entry invariant.
    if (entriesByUuid.size > 1 || page.length < pageSize) {
      return {
        ...firstResponse,
        // A response keeps its headers in its prototype, which is not spread.
        headers: firstResponse.headers,
        data: [...entriesByUuid.values()],
      } as FetchResponse<Array<QueueEntryState>>;
    }
    if (newEntryCount === 0) {
      throw emergencyQueueEntryError(
        EMERGENCY_QUEUE_ENTRY_SEARCH_STALLED,
        'Emergency queue entry pagination did not advance.',
      );
    }
  }
}

function resolveEmergencyQueueCreation(
  response: FetchResponse<Array<QueueEntryState>>,
  request: EmergencyQueueEntryCreationRequest,
): FetchResponse<QueueEntryState> | null {
  if (response.data.length > 1) {
    throw emergencyQueueEntryError(
      EMERGENCY_QUEUE_ENTRY_CREATION_AMBIGUOUS,
      'The emergency visit has multiple active queue entries.',
    );
  }
  const entry = response.data[0];
  if (!entry) {
    return null;
  }
  if (!entry.uuid) {
    throw emergencyQueueEntryError(
      EMERGENCY_QUEUE_ENTRY_UUID_UNAVAILABLE,
      'The active emergency queue entry did not include a UUID.',
    );
  }
  if (!queueEntryMatchesCreation(entry, request)) {
    throw emergencyQueueEntryError(
      EMERGENCY_QUEUE_ENTRY_CREATION_CONFLICT,
      'The emergency visit already has a conflicting active queue entry.',
    );
  }
  return { ...response, data: entry } as FetchResponse<QueueEntryState>;
}

async function createEmergencyQueueEntryOnce(
  request: EmergencyQueueEntryCreationRequest,
): Promise<FetchResponse<QueueEntryState>> {
  const existingResponse = await findActiveEmergencyQueueEntriesForVisit(request.visitUuid);
  const existingEntry = resolveEmergencyQueueCreation(existingResponse, request);
  if (existingEntry) {
    await assertQueueEntryPatientIsAlive(existingEntry.data);
    return existingEntry;
  }

  // Keep the authoritative assertion adjacent to the operational write after
  // all idempotency reads have completed.
  await assertFreshPatientIsAlive(request.patientUuid);
  let writeResponse: FetchResponse<QueueEntryState>;
  try {
    writeResponse = await openmrsFetch<QueueEntryState>(`${restBaseUrl}/visit-queue-entry`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: {
        visit: { uuid: request.visitUuid },
        queueEntry: {
          status: { uuid: request.statusUuid },
          priority: { uuid: request.priorityUuid },
          queue: { uuid: request.queueUuid },
          patient: { uuid: request.patientUuid },
          startedAt: toOmrsIsoString(getServerDate(existingResponse)),
        },
      },
    });
  } catch (error) {
    try {
      const currentResponse = await findActiveEmergencyQueueEntriesForVisit(request.visitUuid);
      const reconciledEntry = resolveEmergencyQueueCreation(currentResponse, request);
      if (reconciledEntry) {
        await assertQueueEntryPatientIsAlive(reconciledEntry.data);
        return reconciledEntry;
      }
    } catch (reconciliationError) {
      const code = (reconciliationError as { code?: string })?.code;
      if (
        code === EMERGENCY_QUEUE_ENTRY_CREATION_AMBIGUOUS ||
        code === EMERGENCY_QUEUE_ENTRY_CREATION_CONFLICT ||
        code === EMERGENCY_QUEUE_ENTRY_PATIENT_UNAVAILABLE ||
        code === DECEASED_PATIENT_OPERATION_BLOCKED ||
        code === PATIENT_VITAL_STATUS_UNAVAILABLE
      ) {
        throw reconciliationError;
      }
      // Preserve the original write error if reconciliation itself is unavailable.
    }
    throw error;
  }

  const currentResponse = await findActiveEmergencyQueueEntriesForVisit(request.visitUuid);
  const createdEntry = resolveEmergencyQueueCreation(currentResponse, request);
  const responseEntryUuid = writeResponse.data?.uuid;
  if (!createdEntry || (responseEntryUuid && createdEntry.data.uuid !== responseEntryUuid)) {
    throw emergencyQueueEntryError(
      EMERGENCY_QUEUE_ENTRY_CREATION_UNVERIFIED,
      'The emergency queue entry creation could not be verified.',
    );
  }
  return { ...writeResponse, data: createdEntry.data } as FetchResponse<QueueEntryState>;
}

export function createEmergencyQueueEntry(
  patientUuid: string,
  visitUuid: string,
  priorityUuid: string,
  statusUuid: string,
  queueUuid: string,
) {
  const request: EmergencyQueueEntryCreationRequest = {
    patientUuid,
    visitUuid,
    priorityUuid,
    statusUuid,
    queueUuid,
  };
  const signature = JSON.stringify(request);
  const pending = pendingEmergencyQueueCreations.get(visitUuid);
  if (pending?.signature === signature) {
    return pending.promise;
  }
  if (pending) {
    return pending.promise.then(
      () => createEmergencyQueueEntry(patientUuid, visitUuid, priorityUuid, statusUuid, queueUuid),
      () => createEmergencyQueueEntry(patientUuid, visitUuid, priorityUuid, statusUuid, queueUuid),
    );
  }

  let trackedPromise: Promise<FetchResponse<QueueEntryState>>;
  trackedPromise = createEmergencyQueueEntryOnce(request).finally(() => {
    if (pendingEmergencyQueueCreations.get(visitUuid)?.promise === trackedPromise) {
      pendingEmergencyQueueCreations.delete(visitUuid);
    }
  });
  pendingEmergencyQueueCreations.set(visitUuid, { signature, promise: trackedPromise });
  return trackedPromise;
}

/**
 * Update an existing emergency queue entry
 * @param queueEntryUuid - UUID of the queue entry to update
 * @param updates - Partial updates to apply
 * @returns Promise with the updated queue entry
 */
export interface QueueEntryState {
  uuid: string;
  startedAt?: string | null;
  status?: { uuid: string };
  priority?: { uuid: string };
  priorityComment?: string | null;
  queue?: { uuid: string };
  patient?: { uuid?: string | null };
  visit?: { uuid?: string | null } | null;
  queueComingFrom?: { uuid?: string | null } | null;
  sortWeight?: number | null;
  endedAt?: string | null;
}

interface QueueEntrySearchResponse {
  results?: Array<QueueEntryState>;
}

export const EMERGENCY_QUEUE_ENTRY_PATIENT_UNAVAILABLE = 'EMERGENCY_QUEUE_ENTRY_PATIENT_UNAVAILABLE';
export const EMERGENCY_QUEUE_ENTRY_ALREADY_ENDED = 'EMERGENCY_QUEUE_ENTRY_ALREADY_ENDED';
export const EMERGENCY_QUEUE_ENTRY_SUBJECT_MISMATCH = 'EMERGENCY_QUEUE_ENTRY_SUBJECT_MISMATCH';
export const EMERGENCY_QUEUE_ENTRY_STATE_UNAVAILABLE = 'EMERGENCY_QUEUE_ENTRY_STATE_UNAVAILABLE';
export const EMERGENCY_QUEUE_ENTRY_UPDATE_UNVERIFIED = 'EMERGENCY_QUEUE_ENTRY_UPDATE_UNVERIFIED';
export const EMERGENCY_QUEUE_ENTRY_TRANSITION_UNVERIFIED = 'EMERGENCY_QUEUE_ENTRY_TRANSITION_UNVERIFIED';
export const EMERGENCY_QUEUE_ENTRY_RECONCILIATION_STALLED = 'EMERGENCY_QUEUE_ENTRY_RECONCILIATION_STALLED';
export const EMERGENCY_QUEUE_ENTRY_CLOSE_UNVERIFIED = 'EMERGENCY_QUEUE_ENTRY_CLOSE_UNVERIFIED';
export const EMERGENCY_QUEUE_ENTRY_TRANSITION_CONFLICT = 'EMERGENCY_QUEUE_ENTRY_TRANSITION_CONFLICT';

const emergencyQueueEntryStateRepresentation =
  'custom:(uuid,startedAt,endedAt,status:(uuid),priority:(uuid),priorityComment,queue:(uuid),patient:(uuid),visit:(uuid),queueComingFrom:(uuid),sortWeight)';

function emergencyQueueEntryError(code: string, message: string) {
  return Object.assign(new Error(message), { code });
}

/**
 * Re-reads the queue entry and its patient instead of trusting a table row or
 * modal payload that may have become stale.
 */
export async function fetchQueueEntryState(queueEntryUuid: string): Promise<FetchResponse<QueueEntryState>> {
  const searchParams = new URLSearchParams({ v: emergencyQueueEntryStateRepresentation });
  return openmrsFetch<QueueEntryState>(`${restBaseUrl}/queue-entry/${queueEntryUuid}?${searchParams.toString()}`);
}

/**
 * Freshly verifies that a queue entry is still active for the patient and visit
 * about to receive a clinical write. Callers must still perform the patient
 * vital-status assertion immediately before their own write.
 */
export async function assertEmergencyQueueEntryIsActiveForSubject(
  queueEntryUuid: string,
  patientUuid: string,
  visitUuid: string,
  requireActive = true,
) {
  const response = await fetchQueueEntryState(queueEntryUuid);
  const normalizeUuid = (uuid: string) => uuid.trim().toLowerCase();
  const hasVerifiableEndState =
    response.data.endedAt === null ||
    (typeof response.data.endedAt === 'string' && !Number.isNaN(new Date(response.data.endedAt).valueOf()));
  if (
    normalizeUuid(response.data.uuid ?? '') !== normalizeUuid(queueEntryUuid) ||
    !Object.hasOwn(response.data, 'endedAt') ||
    !hasVerifiableEndState ||
    !response.data.startedAt ||
    Number.isNaN(new Date(response.data.startedAt).valueOf())
  ) {
    throw emergencyQueueEntryError(
      EMERGENCY_QUEUE_ENTRY_STATE_UNAVAILABLE,
      'The emergency queue entry state could not be verified.',
    );
  }
  if (requireActive && response.data.endedAt) {
    throw emergencyQueueEntryError(
      EMERGENCY_QUEUE_ENTRY_ALREADY_ENDED,
      'Cannot record emergency care for a queue entry that has already ended or transitioned.',
    );
  }
  if (!response.data.patient?.uuid) {
    throw emergencyQueueEntryError(
      EMERGENCY_QUEUE_ENTRY_PATIENT_UNAVAILABLE,
      'The emergency queue entry patient could not be verified.',
    );
  }
  if (
    normalizeUuid(response.data.patient.uuid) !== normalizeUuid(patientUuid) ||
    normalizeUuid(response.data.visit?.uuid ?? '') !== normalizeUuid(visitUuid)
  ) {
    throw emergencyQueueEntryError(
      EMERGENCY_QUEUE_ENTRY_SUBJECT_MISMATCH,
      'The emergency queue entry does not match the patient and visit being recorded.',
    );
  }
  return response;
}

async function assertQueueEntryPatientIsAlive(queueEntry: QueueEntryState) {
  const patientUuid = queueEntry.patient?.uuid;
  if (!patientUuid) {
    throw emergencyQueueEntryError(
      EMERGENCY_QUEUE_ENTRY_PATIENT_UNAVAILABLE,
      'The emergency queue entry patient could not be verified.',
    );
  }

  return assertFreshPatientIsAlive(patientUuid);
}

function queueEntryMatchesUpdate(
  queueEntry: QueueEntryState,
  updates: { priorityUuid?: string; statusUuid?: string; priorityComment?: string },
) {
  return (
    (!updates.statusUuid || queueEntry.status?.uuid === updates.statusUuid) &&
    (!updates.priorityUuid || queueEntry.priority?.uuid === updates.priorityUuid) &&
    (!updates.priorityComment || queueEntry.priorityComment === updates.priorityComment)
  );
}

export async function updateEmergencyQueueEntry(
  queueEntryUuid: string,
  updates: {
    priorityUuid?: string;
    statusUuid?: string;
    priorityComment?: string;
  },
) {
  const body: Record<string, unknown> = {};

  if (updates.priorityUuid) {
    body.priority = { uuid: updates.priorityUuid };
  }

  if (updates.statusUuid) {
    body.status = { uuid: updates.statusUuid };
  }

  if (updates.priorityComment) {
    body.priorityComment = updates.priorityComment;
  }

  const freshResponse = await fetchQueueEntryState(queueEntryUuid);
  if (freshResponse.data.endedAt) {
    throw emergencyQueueEntryError(
      EMERGENCY_QUEUE_ENTRY_ALREADY_ENDED,
      'Cannot update an emergency queue entry that has already ended.',
    );
  }
  await assertQueueEntryPatientIsAlive(freshResponse.data);

  let response: FetchResponse;
  try {
    response = await openmrsFetch(`${restBaseUrl}/queue-entry/${queueEntryUuid}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body,
    });
  } catch (error) {
    let current: FetchResponse<QueueEntryState>;
    try {
      current = await fetchQueueEntryState(queueEntryUuid);
    } catch {
      throw error;
    }
    if (!current.data.endedAt && queueEntryMatchesUpdate(current.data, updates)) {
      await assertQueueEntryPatientIsAlive(current.data);
      return null;
    }
    throw error;
  }

  const current = await fetchQueueEntryState(queueEntryUuid);
  if (current.data.endedAt || !queueEntryMatchesUpdate(current.data, updates)) {
    throw emergencyQueueEntryError(
      EMERGENCY_QUEUE_ENTRY_UPDATE_UNVERIFIED,
      'The emergency queue entry update could not be verified.',
    );
  }
  return response;
}

/** The server's time in a response, which has no fractions of a second. */
export function getServerDate(response: Pick<FetchResponse, 'headers'>): Date {
  const date = new Date(response.headers?.get?.('Date') ?? Number.NaN);
  return Number.isNaN(date.valueOf()) ? new Date() : date;
}

/**
 * End a queue entry (mark as ended)
 * @param queueEntryUuid - UUID of the queue entry to end
 * @returns Promise with the ended queue entry
 */
export async function endEmergencyQueueEntry(queueEntryUuid: string) {
  const freshResponse = await fetchQueueEntryState(queueEntryUuid);
  if (freshResponse.data.endedAt) {
    if (await findAnyEmergencyQueueTransitionSuccessor(freshResponse.data)) {
      throw emergencyQueueEntryError(
        EMERGENCY_QUEUE_ENTRY_TRANSITION_CONFLICT,
        'The emergency queue entry was transitioned by another user.',
      );
    }
    return freshResponse;
  }

  const serverDate = getServerDate(freshResponse);
  const startedAt = freshResponse.data.startedAt ? new Date(freshResponse.data.startedAt) : null;
  const endedAt = startedAt && !Number.isNaN(startedAt.valueOf()) && startedAt > serverDate ? startedAt : serverDate;

  try {
    await openmrsFetch(`${restBaseUrl}/queue-entry/${queueEntryUuid}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: {
        endedAt: dayjs(endedAt).format(omrsDateFormat),
      },
    });
  } catch (error) {
    let current: FetchResponse<QueueEntryState>;
    try {
      current = await fetchQueueEntryState(queueEntryUuid);
    } catch {
      // Preserve the original write error when its outcome cannot be verified.
      throw error;
    }
    if (!current.data.endedAt) {
      throw error;
    }
    if (await findAnyEmergencyQueueTransitionSuccessor(current.data, freshResponse.data.startedAt)) {
      throw emergencyQueueEntryError(
        EMERGENCY_QUEUE_ENTRY_TRANSITION_CONFLICT,
        'The emergency queue entry was transitioned by another user.',
      );
    }
    return current;
  }

  const current = await fetchQueueEntryState(queueEntryUuid);
  if (!current.data.endedAt) {
    throw emergencyQueueEntryError(
      EMERGENCY_QUEUE_ENTRY_CLOSE_UNVERIFIED,
      'The emergency queue entry close could not be verified.',
    );
  }
  if (await findAnyEmergencyQueueTransitionSuccessor(current.data, freshResponse.data.startedAt)) {
    throw emergencyQueueEntryError(
      EMERGENCY_QUEUE_ENTRY_TRANSITION_CONFLICT,
      'The emergency queue entry was transitioned by another user.',
    );
  }
  return current;
}

interface EmergencyQueueTransitionParams {
  queueEntryToTransition: string;
  newStatus?: string;
  newPriority?: string;
  newPriorityComment?: string;
  newQueue?: string;
}

function isSameQueueEntrySubject(candidate: QueueEntryState, source: QueueEntryState) {
  if (source.visit?.uuid) {
    return candidate.visit?.uuid === source.visit.uuid;
  }
  return !candidate.visit?.uuid && Boolean(source.patient?.uuid) && candidate.patient?.uuid === source.patient.uuid;
}

function queueEntryMatchesTransition(
  candidate: QueueEntryState,
  source: QueueEntryState,
  params: EmergencyQueueTransitionParams,
) {
  const sourceEndedAt = source.endedAt ? new Date(source.endedAt).valueOf() : Number.NaN;
  const candidateStartedAt = candidate.startedAt ? new Date(candidate.startedAt).valueOf() : Number.NaN;

  return (
    candidate.uuid !== source.uuid &&
    Number.isFinite(sourceEndedAt) &&
    candidateStartedAt === sourceEndedAt &&
    isSameQueueEntrySubject(candidate, source) &&
    candidate.queueComingFrom?.uuid === source.queue?.uuid &&
    candidate.queue?.uuid === (params.newQueue ?? source.queue?.uuid) &&
    candidate.status?.uuid === (params.newStatus ?? source.status?.uuid) &&
    candidate.priority?.uuid === (params.newPriority ?? source.priority?.uuid) &&
    (candidate.priorityComment ?? '') === (params.newPriorityComment ?? source.priorityComment ?? '')
  );
}

function isPossibleDirectTransitionSuccessor(
  candidate: QueueEntryState,
  source: QueueEntryState,
  activeSourceStartedAt?: string | null,
) {
  const sourceEndedAt = source.endedAt ? new Date(source.endedAt).valueOf() : Number.NaN;
  const candidateStartedAt = candidate.startedAt ? new Date(candidate.startedAt).valueOf() : Number.NaN;
  const activeSourceStart = activeSourceStartedAt ? new Date(activeSourceStartedAt).valueOf() : Number.NaN;
  const matchesTransitionWindow = Number.isFinite(activeSourceStart)
    ? candidateStartedAt >= activeSourceStart && candidateStartedAt <= sourceEndedAt
    : candidateStartedAt === sourceEndedAt;

  return (
    candidate.uuid !== source.uuid &&
    isSameQueueEntrySubject(candidate, source) &&
    candidate.queueComingFrom?.uuid === source.queue?.uuid &&
    Number.isFinite(sourceEndedAt) &&
    Number.isFinite(candidateStartedAt) &&
    matchesTransitionWindow
  );
}

async function findEmergencyQueueSuccessor(
  source: QueueEntryState,
  matches: (candidate: QueueEntryState) => boolean,
): Promise<FetchResponse<QueueEntryState> | null> {
  const subject = source.visit?.uuid
    ? { visit: source.visit.uuid }
    : source.patient?.uuid
      ? { patient: source.patient.uuid }
      : null;
  if (!source.endedAt || !source.queue?.uuid || !subject) {
    return null;
  }

  const pageSize = 100;
  const seenEntries = new Set<string>();
  for (let startIndex = 0; ; startIndex += pageSize) {
    const searchParams = new URLSearchParams({
      ...subject,
      queueComingFrom: source.queue.uuid,
      limit: String(pageSize),
      startIndex: String(startIndex),
      v: emergencyQueueEntryStateRepresentation,
    });
    const response = await openmrsFetch<QueueEntrySearchResponse>(
      `${restBaseUrl}/queue-entry?${searchParams.toString()}`,
    );
    const page = response.data?.results ?? [];
    const matchingEntry = page.find(matches);
    if (matchingEntry) {
      return { ...response, data: matchingEntry } as FetchResponse<QueueEntryState>;
    }

    let newEntryCount = 0;
    page.forEach((entry) => {
      if (!seenEntries.has(entry.uuid)) {
        seenEntries.add(entry.uuid);
        newEntryCount += 1;
      }
    });
    if (page.length < pageSize) {
      return null;
    }
    if (newEntryCount === 0) {
      throw emergencyQueueEntryError(
        EMERGENCY_QUEUE_ENTRY_RECONCILIATION_STALLED,
        'Emergency queue transition reconciliation did not advance.',
      );
    }
  }
}

function findAnyEmergencyQueueTransitionSuccessor(source: QueueEntryState, activeSourceStartedAt?: string | null) {
  return findEmergencyQueueSuccessor(source, (candidate) =>
    isPossibleDirectTransitionSuccessor(candidate, source, activeSourceStartedAt),
  );
}

/** Finds the exact successor requested by this transition, across capped result pages. */
async function findEmergencyQueueTransitionSuccessor(
  source: QueueEntryState,
  params: EmergencyQueueTransitionParams,
): Promise<FetchResponse<QueueEntryState> | null> {
  return findEmergencyQueueSuccessor(source, (candidate) => queueEntryMatchesTransition(candidate, source, params));
}

/**
 * Transition a queue entry using the OpenMRS Queue Module transition endpoint.
 * This ends the current entry and creates a new one with the specified parameters.
 */
export async function transitionEmergencyQueueEntry(params: EmergencyQueueTransitionParams) {
  const freshResponse = await fetchQueueEntryState(params.queueEntryToTransition);
  await assertQueueEntryPatientIsAlive(freshResponse.data);

  if (freshResponse.data.endedAt) {
    const existingSuccessor = await findEmergencyQueueTransitionSuccessor(freshResponse.data, params);
    if (existingSuccessor) {
      await assertQueueEntryPatientIsAlive(freshResponse.data);
      return existingSuccessor;
    }
    throw emergencyQueueEntryError(
      EMERGENCY_QUEUE_ENTRY_ALREADY_ENDED,
      'Cannot transition an emergency queue entry that has already ended.',
    );
  }

  try {
    await openmrsFetch(`${restBaseUrl}/queue-entry/transition`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: params,
    });
  } catch (error) {
    let current: FetchResponse<QueueEntryState>;
    let successor: FetchResponse<QueueEntryState> | null;
    try {
      current = await fetchQueueEntryState(params.queueEntryToTransition);
      successor = await findEmergencyQueueTransitionSuccessor(current.data, params);
    } catch {
      // Preserve the original write error when its outcome cannot be verified.
      throw error;
    }
    if (successor) {
      // Do not let a response-loss reconciliation resume care if the patient
      // died while the transition request was in flight.
      await assertQueueEntryPatientIsAlive(current.data);
      return successor;
    }
    throw error;
  }

  const current = await fetchQueueEntryState(params.queueEntryToTransition);
  const successor = await findEmergencyQueueTransitionSuccessor(current.data, params);
  if (!successor) {
    throw emergencyQueueEntryError(
      EMERGENCY_QUEUE_ENTRY_TRANSITION_UNVERIFIED,
      'The emergency queue transition could not be verified.',
    );
  }
  await assertQueueEntryPatientIsAlive(current.data);
  return successor;
}

/**
 * Closes a visit through the backend operation meant for care staff: updating the visit directly
 * also requires administrative privileges that their roles do not have.
 *
 * @param stopDatetime - When it ended. By default, now, after everything the server has recorded.
 */
export async function closeVisit(visitUuid: string, stopDatetime?: Date) {
  let stop = stopDatetime;
  if (!stop) {
    const response = await openmrsFetch(`${restBaseUrl}/visit/${visitUuid}?v=custom:(uuid)`);
    // A second later, because the database rounds the fractions of the last records.
    stop = new Date(getServerDate(response).valueOf() + 1000);
  }
  return openmrsFetch(`${restBaseUrl}/clinicalvisitclosure`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: { visitUuid, stopDatetime: toOmrsIsoString(stop) },
  });
}
