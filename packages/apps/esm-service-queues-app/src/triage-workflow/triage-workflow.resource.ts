import { type FetchResponse, getConfig, openmrsFetch, restBaseUrl } from '@openmrs/esm-framework';
import {
  copyFinanciadorToVisit,
  FINANCIADOR_VISIT_ATTRIBUTE_TYPE_UUID,
  fetchPersonInsurance,
  fetchVisitInsurance,
  getCodedValueUuid,
  getLinkedAppointmentUuids,
  getPersonSisFinancingState,
  getSisFinancingState,
  getTextValue,
  INSURANCE_NUMBER_VISIT_ATTRIBUTE_TYPE_UUID,
  type PersonInsurance,
  SIS_ACCREDITATION_CHECKED_AT_VISIT_ATTRIBUTE_TYPE_UUID,
  SIS_ACCREDITATION_STATUS_VISIT_ATTRIBUTE_TYPE_UUID,
} from '@openmrs/esm-patient-common-lib';
import dayjs from 'dayjs';
import { useEffect } from 'react';
import useSWR from 'swr';

import { omrsDateFormat, timeZone } from '../constants';
import { transitionQueueEntry } from '../modals/queue-entry-actions.resource';
import { type Appointment, type QueueEntry } from '../types';

const serviceQueuesModuleName = '@sihsalus/esm-service-queues-app';

type AttributeValue = string | { uuid?: string; display?: string } | null | undefined;

interface AppointmentRoutingRule {
  appointmentLocationUuid: string;
  appointmentServiceUuid: string;
  queueUuid: string;
}

export interface AppointmentTriageConfig {
  appointmentArrivalRules: Array<AppointmentRoutingRule>;
  appointmentVisitAttributeTypeUuid: string;
  triageRouting: {
    enabled: boolean;
    encounterTypeUuid: string;
    queueLocationUuid: string;
    queueUuid: string;
  };
}

interface ServiceQueuesRoutingConfig {
  concepts: {
    defaultStatusConceptUuid: string;
  };
}

interface AppointmentSummary {
  uuid: string;
  voided?: boolean;
  startDateTime?: Date | number | string;
  location?: { uuid?: string; name?: string };
  patient?: { uuid?: string };
  service?: { uuid?: string; name?: string };
  status?: string;
}

export type TriageState = 'loading' | 'pending' | 'completed' | 'notRequired';
export type SisState = 'active' | 'inactive' | 'pending' | 'notConsulted' | 'missing' | 'notApplicable';

export interface QueueWorkflowMetadata {
  appointmentStartDateTime?: string;
  appointmentUuid?: string;
  /** Only a persisted appointment link with a matching patient can select a clinical workflow. */
  appointmentServiceUuid?: string;
  destinationQueueUuid?: string;
  isTriageQueue: boolean;
  sisState: SisState;
  /** False mientras la cobertura del paciente no se pudo leer (carga o error). */
  isSisStateResolved: boolean;
  triageState: TriageState;
}

interface VisitAttributeSummary {
  attributeType?: { uuid?: string };
  dateCreated?: string;
  value?: AttributeValue;
  voided?: boolean;
}

type VisitAttributesSource = { attributes?: unknown } | null | undefined;

/** Atributos vigentes de un tipo, en el orden recibido. Un atributo anulado nunca cuenta. */
function getActiveAttributes(visit: VisitAttributesSource, attributeTypeUuid: string): Array<VisitAttributeSummary> {
  const attributes = (visit?.attributes ?? []) as Array<VisitAttributeSummary>;
  return attributes.filter((attribute) => !attribute.voided && attribute.attributeType?.uuid === attributeTypeUuid);
}

function getAttributeValue(queueEntry: QueueEntry, attributeTypeUuid: string): AttributeValue {
  return getActiveAttributes(queueEntry.visit, attributeTypeUuid)[0]?.value;
}

/**
 * Cita que la tabla muestra para una entrada. Cada llegada a una visita compartida
 * agrega su vínculo después de los anteriores, así que el último vigente es el de
 * la llegada más reciente. La decisión de enrutar no depende de este orden: la
 * confirma `transitionTriagedPatient` con la fecha de cada vínculo.
 */
export function getLinkedAppointmentUuid(queueEntry: QueueEntry, config?: AppointmentTriageConfig): string | null {
  const linkedAppointmentUuids = getLinkedAppointmentUuids(
    queueEntry.visit ?? {},
    config?.appointmentVisitAttributeTypeUuid,
  );
  return linkedAppointmentUuids[linkedAppointmentUuids.length - 1] ?? null;
}

function getQueueEntryReferenceDate(queueEntry: QueueEntry): dayjs.Dayjs | null {
  const value = queueEntry.visit?.startDatetime ?? queueEntry.startedAt;
  const parsed = value ? dayjs(value) : null;
  return parsed?.isValid() ? parsed : null;
}

function toAppointmentDate(value: AppointmentSummary['startDateTime']): Date | null {
  if (value == null) {
    return null;
  }
  const normalizedValue = typeof value === 'number' && Math.abs(value) < 100_000_000_000 ? value * 1000 : value;
  const date = normalizedValue instanceof Date ? new Date(normalizedValue.valueOf()) : new Date(normalizedValue);
  return Number.isNaN(date.valueOf()) ? null : date;
}

function normalizeAppointmentStatus(status?: string) {
  return typeof status === 'string' ? status.replace(/[\s_-]/g, '').toLowerCase() : '';
}

function hasCheckedIn(status?: string): boolean {
  const normalized = normalizeAppointmentStatus(status);
  return normalized === 'checkedin' || normalized === 'arrived';
}

function getAppointmentStatusRank(status: string | undefined): number {
  if (hasCheckedIn(status)) {
    return 0;
  }
  const normalizedStatus = normalizeAppointmentStatus(status);
  if (normalizedStatus === 'scheduled' || normalizedStatus === 'requested' || normalizedStatus === 'waitlist') {
    return 1;
  }
  return 2;
}

/**
 * Resolves a legacy queue entry without an appointment link using only
 * appointments for the same patient, calendar day and UPSS. If several remain,
 * the checked-in appointment wins, followed by the one closest to queue entry.
 */
export function selectAppointmentForQueueEntry(
  queueEntry: QueueEntry,
  appointments: Array<AppointmentSummary>,
): AppointmentSummary | undefined {
  const patientUuid = queueEntry.patient?.uuid;
  const referenceDate = getQueueEntryReferenceDate(queueEntry);
  if (!patientUuid || !referenceDate) {
    return undefined;
  }

  const referenceDay = referenceDate.tz(timeZone).format('YYYY-MM-DD');
  const visitLocationUuid = queueEntry.visit?.location?.uuid;
  const candidates = appointments.filter((appointment) => {
    const appointmentDate = toAppointmentDate(appointment.startDateTime);
    if (!appointmentDate || appointment.patient?.uuid !== patientUuid) {
      return false;
    }
    if (dayjs(appointmentDate).tz(timeZone).format('YYYY-MM-DD') !== referenceDay) {
      return false;
    }
    return !visitLocationUuid || !appointment.location?.uuid || appointment.location.uuid === visitLocationUuid;
  });

  return candidates.sort((left, right) => {
    const statusDifference = getAppointmentStatusRank(left.status) - getAppointmentStatusRank(right.status);
    if (statusDifference !== 0) {
      return statusDifference;
    }
    const leftDate = toAppointmentDate(left.startDateTime);
    const rightDate = toAppointmentDate(right.startDateTime);
    const leftDistance = leftDate ? Math.abs(leftDate.valueOf() - referenceDate.valueOf()) : Number.POSITIVE_INFINITY;
    const rightDistance = rightDate
      ? Math.abs(rightDate.valueOf() - referenceDate.valueOf())
      : Number.POSITIVE_INFINITY;
    return leftDistance - rightDistance;
  })[0];
}

function normalizeAppointmentStartDateTime(value: AppointmentSummary['startDateTime']): string | undefined {
  return toAppointmentDate(value)?.toISOString();
}

export function getSisState(queueEntry: QueueEntry): SisState {
  const funderUuid = getCodedValueUuid(getAttributeValue(queueEntry, FINANCIADOR_VISIT_ATTRIBUTE_TYPE_UUID));
  const insuranceNumber = getTextValue(getAttributeValue(queueEntry, INSURANCE_NUMBER_VISIT_ATTRIBUTE_TYPE_UUID));
  const statusUuid = getCodedValueUuid(
    getAttributeValue(queueEntry, SIS_ACCREDITATION_STATUS_VISIT_ATTRIBUTE_TYPE_UUID),
  );
  const accreditationCheckedAt = getTextValue(
    getAttributeValue(queueEntry, SIS_ACCREDITATION_CHECKED_AT_VISIT_ATTRIBUTE_TYPE_UUID),
  );
  return getSisFinancingState({
    financiadorUuid: funderUuid,
    insuranceNumber,
    accreditationStatusUuid: statusUuid,
    accreditationCheckedAt,
  });
}

/**
 * The patient affiliation is the freshest insurance information available.
 * A visit keeps its own financing snapshot, but queue decisions must not keep
 * presenting that snapshot as current after Admission corrects the patient.
 */
export function getPersonSisState(personInsurance: PersonInsurance): SisState {
  // Delegado al helper canonico: aplica la misma regla de confianza que el
  // copiado persona→visita, de modo que un E temporal sin verificacion
  // confiable lee `missing` aqui y en la visita. Antes leia `active`, y la
  // revalidacion reventaba con «no pudo sincronizarse» (o dejaba pasar al
  // paciente en el camino sin permisos de visita).
  return getPersonSisFinancingState(personInsurance);
}

/**
 * Refreshes the visit financing from the current patient affiliation and then
 * reads it back. Triage uses the persisted result, not an optimistic value, so
 * downstream billing and FUA consumers see the same coverage decision.
 */
export async function refreshVisitSisStateFromPerson(queueEntry: QueueEntry): Promise<SisState> {
  const patientUuid = queueEntry.patient?.uuid;
  const visitUuid = queueEntry.visit?.uuid;
  if (!patientUuid || !visitUuid) {
    throw new Error('La entrada de cola no tiene un paciente y una atención asociados para validar el SIS.');
  }

  const currentPersonState = getPersonSisState(await fetchPersonInsurance(patientUuid));
  await copyFinanciadorToVisit({ patientUuid, visitUuid, onlyFillMissing: false });
  const persistedVisitState = getSisFinancingState(await fetchVisitInsurance(visitUuid));

  if (persistedVisitState !== currentPersonState) {
    throw new Error('El estado SIS actual del paciente no pudo sincronizarse con la atención.');
  }

  return persistedVisitState;
}

/**
 * Reads the current affiliation even when the user cannot mutate visits. This
 * keeps the clinical gate correct without turning an RBAC difference into a
 * broken triage button.
 */
export async function revalidateCurrentSisState(
  queueEntry: QueueEntry,
  canSynchronizeVisit: boolean,
): Promise<SisState> {
  if (canSynchronizeVisit) {
    return refreshVisitSisStateFromPerson(queueEntry);
  }

  const patientUuid = queueEntry.patient?.uuid;
  if (!patientUuid) {
    throw new Error('La entrada de cola no tiene un paciente asociado para validar el SIS.');
  }

  return getPersonSisState(await fetchPersonInsurance(patientUuid));
}

export function getTriageState(
  queueEntry: QueueEntry,
  config?: AppointmentTriageConfig,
  appointment?: AppointmentSummary,
): TriageState {
  if (!config?.triageRouting?.enabled) {
    return 'notRequired';
  }
  const hasAppointmentContext = Boolean(getLinkedAppointmentUuid(queueEntry, config) || appointment?.uuid);
  const isTriageQueue = queueEntry.queue?.uuid === config.triageRouting.queueUuid;
  if (!hasAppointmentContext && !isTriageQueue) {
    return 'notRequired';
  }
  const requiresTriage = isTriageQueue || Boolean(getDestinationQueueUuid(appointment, config));
  if (!requiresTriage) {
    return 'notRequired';
  }
  // Cada llegada pone al paciente en la cola de triaje. Mientras siga ahí solo
  // cuenta el triaje registrado desde que entró: en una consulta compartida, el
  // de una llegada anterior no exime a la siguiente. Fuera de esa cola basta con
  // que la consulta tenga uno. Una entrada de triaje sin fecha de inicio válida
  // queda pendiente; nunca se da el triaje por hecho.
  const arrivedAt = isTriageQueue ? toAppointmentDate(queueEntry.startedAt)?.valueOf() : undefined;
  if (isTriageQueue && arrivedAt === undefined) {
    return 'pending';
  }
  const completed = queueEntry.visit?.encounters?.some((encounter) => {
    if (encounter.voided || encounter.encounterType?.uuid !== config.triageRouting.encounterTypeUuid) {
      return false;
    }
    if (arrivedAt === undefined) {
      return true;
    }
    const recordedAt = toAppointmentDate(encounter.encounterDatetime)?.valueOf();
    return recordedAt !== undefined && recordedAt >= arrivedAt;
  });
  return completed ? 'completed' : 'pending';
}

export async function getAppointmentTriageConfig(): Promise<AppointmentTriageConfig> {
  const config = (await getConfig(serviceQueuesModuleName)) as unknown as {
    appointmentTriage: AppointmentTriageConfig;
  };
  return config.appointmentTriage;
}

async function fetchAppointment(appointmentUuid: string, options?: { cache: 'no-store' }): Promise<AppointmentSummary> {
  const response = await openmrsFetch<AppointmentSummary>(
    `${restBaseUrl}/appointments/${encodeURIComponent(appointmentUuid)}`,
    options,
  );
  return response.data;
}

const visitLinksRepresentation = 'custom:(uuid,attributes:(uuid,voided,dateCreated,value,attributeType:(uuid)))';

/**
 * En una visita compartida cada llegada agrega su propio vínculo con la cita, así
 * que la cita de esta llegada es la del vínculo vigente creado más recientemente.
 * Se lee del servidor porque la entrada de la tabla no trae esas fechas. Devuelve
 * null cuando los datos no permiten decidirlo: un vínculo sin fecha válida o dos
 * citas distintas vinculadas en el mismo instante. Nunca se elige por descarte.
 */
async function fetchLatestLinkedAppointmentUuid(visitUuid: string, attributeTypeUuid: string): Promise<string | null> {
  const response = await openmrsFetch<{ attributes?: Array<VisitAttributeSummary> }>(
    `${restBaseUrl}/visit/${encodeURIComponent(visitUuid)}?v=${encodeURIComponent(visitLinksRepresentation)}`,
    { cache: 'no-store' },
  );
  const linkedAtByAppointment = new Map<string, number>();
  for (const link of getActiveAttributes(response.data, attributeTypeUuid)) {
    const appointmentUuid = getCodedValueUuid(link.value);
    if (!appointmentUuid) {
      continue;
    }
    const linkedAt = toAppointmentDate(link.dateCreated)?.valueOf();
    if (linkedAt === undefined) {
      return null;
    }
    linkedAtByAppointment.set(
      appointmentUuid,
      Math.max(linkedAt, linkedAtByAppointment.get(appointmentUuid) ?? linkedAt),
    );
  }
  const [latest, previous] = Array.from(linkedAtByAppointment).sort((left, right) => right[1] - left[1]);
  return latest && latest[1] !== previous?.[1] ? latest[0] : null;
}

async function fetchAppointmentsForDate(date: string): Promise<Array<AppointmentSummary>> {
  const startDate = dayjs.tz(date, timeZone).startOf('day').format(omrsDateFormat);
  const endDate = dayjs.tz(date, timeZone).endOf('day').format(omrsDateFormat);
  const response = await openmrsFetch<Array<Appointment>>(`${restBaseUrl}/appointments/search`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: { startDate, endDate },
  });
  return response.data ?? [];
}

function getDestinationQueueUuid(
  appointment: AppointmentSummary | undefined,
  config: AppointmentTriageConfig | undefined,
): string | undefined {
  if (!appointment?.service?.uuid || !appointment.location?.uuid || !config) {
    return undefined;
  }
  const matchingRules = config.appointmentArrivalRules.filter(
    (rule) =>
      rule.appointmentServiceUuid === appointment.service?.uuid &&
      rule.appointmentLocationUuid === appointment.location?.uuid,
  );
  return matchingRules.length === 1 ? matchingRules[0].queueUuid : undefined;
}

export function useQueueWorkflowMetadata(queueEntries: Array<QueueEntry>) {
  const appointmentConfig = useSWR<AppointmentTriageConfig, Error>(
    'sihsalus-appointment-triage-config',
    getAppointmentTriageConfig,
  );
  const appointmentUuids = Array.from(
    new Set(
      queueEntries
        .map((entry) => getLinkedAppointmentUuid(entry, appointmentConfig.data))
        .filter((uuid): uuid is string => Boolean(uuid)),
    ),
  ).sort();
  const appointments = useSWR<Map<string, AppointmentSummary>, Error>(
    appointmentConfig.data && appointmentUuids.length > 0
      ? ['sihsalus-queue-appointments', appointmentUuids.join(',')]
      : null,
    async () => {
      const results = await Promise.all(appointmentUuids.map((uuid) => fetchAppointment(uuid)));
      return new Map(results.map((appointment) => [appointment.uuid, appointment]));
    },
  );
  const fallbackDates = Array.from(
    new Set(
      appointmentConfig.data
        ? queueEntries
            .filter((entry) => !getLinkedAppointmentUuid(entry, appointmentConfig.data))
            .map((entry) => getQueueEntryReferenceDate(entry)?.tz(timeZone).format('YYYY-MM-DD'))
            .filter((date): date is string => Boolean(date))
        : [],
    ),
  ).sort();
  const fallbackAppointments = useSWR<Map<string, Array<AppointmentSummary>>, Error>(
    fallbackDates.length > 0 ? ['sihsalus-queue-appointment-fallback', fallbackDates.join(',')] : null,
    async () => {
      const results = await Promise.all(
        fallbackDates.map(async (date) => [date, await fetchAppointmentsForDate(date)] as const),
      );
      return new Map(results);
    },
  );
  const patientUuids = Array.from(
    new Set(queueEntries.map((entry) => entry.patient?.uuid).filter((uuid): uuid is string => Boolean(uuid))),
  ).sort();
  const patientSisStates = useSWR<Map<string, SisState>, Error>(
    patientUuids.length > 0 ? ['sihsalus-queue-patient-insurance', patientUuids.join(',')] : null,
    async () => {
      // allSettled y no all: si la afiliacion de UN paciente falla, el resto de
      // la cola debe seguir resolviendo. Con Promise.all un solo 404/timeout
      // dejaba el mapa entero vacio y toda la cola pedia Caja.
      const settled = await Promise.allSettled(
        patientUuids.map(
          async (patientUuid) => [patientUuid, getPersonSisState(await fetchPersonInsurance(patientUuid))] as const,
        ),
      );
      return new Map(
        settled
          .filter(
            (result): result is PromiseFulfilledResult<readonly [string, SisState]> => result.status === 'fulfilled',
          )
          .map((result) => result.value),
      );
    },
    { refreshInterval: 30_000, revalidateOnFocus: true },
  );

  useEffect(() => {
    const refreshCurrentCoverage = () => {
      void patientSisStates.mutate();
    };
    globalThis.addEventListener('queue-entry-updated', refreshCurrentCoverage);
    return () => globalThis.removeEventListener('queue-entry-updated', refreshCurrentCoverage);
  }, [patientSisStates.mutate]);

  const entries = queueEntries.map((entry) => {
    const isTriageConfigLoading = !appointmentConfig.data && appointmentConfig.isLoading;
    const appointmentUuid = getLinkedAppointmentUuid(entry, appointmentConfig.data) ?? undefined;
    const fallbackDate = getQueueEntryReferenceDate(entry)?.tz(timeZone).format('YYYY-MM-DD');
    const appointment = appointmentUuid
      ? appointments.data?.get(appointmentUuid)
      : selectAppointmentForQueueEntry(entry, fallbackDate ? (fallbackAppointments.data?.get(fallbackDate) ?? []) : []);
    const workflow: QueueWorkflowMetadata = {
      appointmentStartDateTime: normalizeAppointmentStartDateTime(appointment?.startDateTime),
      appointmentUuid: appointmentUuid ?? appointment?.uuid,
      appointmentServiceUuid:
        appointmentUuid && appointment?.patient?.uuid === entry.patient?.uuid ? appointment.service?.uuid : undefined,
      destinationQueueUuid: getDestinationQueueUuid(appointment, appointmentConfig.data),
      isTriageQueue: entry.queue?.uuid === appointmentConfig.data?.triageRouting?.queueUuid,
      // Never advertise an old visit snapshot as active while current patient
      // coverage is loading or could not be read. This is intentionally
      // fail-closed because the value gates clinical triage.
      sisState: patientSisStates.data?.get(entry.patient?.uuid) ?? 'notConsulted',
      isSisStateResolved: Boolean(entry.patient?.uuid && patientSisStates.data?.has(entry.patient.uuid)),
      triageState: isTriageConfigLoading ? 'loading' : getTriageState(entry, appointmentConfig.data, appointment),
    };
    return { ...entry, workflow };
  });

  return {
    appointmentConfig: appointmentConfig.data,
    entries,
    error: appointmentConfig.error ?? appointments.error ?? patientSisStates.error,
    isLoading:
      appointmentConfig.isLoading ||
      (appointmentUuids.length > 0 && appointments.isLoading) ||
      (fallbackDates.length > 0 && fallbackAppointments.isLoading) ||
      (patientUuids.length > 0 && patientSisStates.isLoading),
  };
}

export async function transitionTriagedPatient(queueEntry: QueueEntry): Promise<FetchResponse<QueueEntry>> {
  const config = await getAppointmentTriageConfig();
  const linkedAppointmentUuids = getLinkedAppointmentUuids(
    queueEntry.visit ?? {},
    config?.appointmentVisitAttributeTypeUuid,
  );
  if (linkedAppointmentUuids.length === 0) {
    throw new Error('La consulta no conserva el vínculo con la cita que originó el triaje.');
  }
  const patientUuid = queueEntry.patient?.uuid;
  const visitUuid = queueEntry.visit?.uuid;
  const queueUuid = config.triageRouting.queueUuid;
  if (
    !config.triageRouting.enabled ||
    !queueUuid ||
    queueEntry.queue?.uuid !== queueUuid ||
    !patientUuid ||
    !visitUuid ||
    !queueEntry.uuid
  ) {
    throw new Error('No se pudo confirmar el origen de la derivación de triaje.');
  }
  // Con una sola cita vinculada no hay nada que decidir. En una visita compartida
  // el paciente va a la cola de la cita de esta llegada, no a la primera vinculada.
  const appointmentUuid =
    linkedAppointmentUuids.length === 1
      ? linkedAppointmentUuids[0]
      : await fetchLatestLinkedAppointmentUuid(visitUuid, config.appointmentVisitAttributeTypeUuid);
  if (!appointmentUuid) {
    throw new Error('No se pudo confirmar el origen de la derivación de triaje.');
  }
  const appointment = await fetchAppointment(appointmentUuid, {
    cache: 'no-store',
  });
  if (
    appointment?.uuid !== appointmentUuid ||
    appointment.voided ||
    appointment.patient?.uuid !== patientUuid ||
    !hasCheckedIn(appointment.status)
  ) {
    throw new Error('No se pudo verificar la llegada del paciente a la cita de triaje.');
  }
  const destinationQueueUuid = getDestinationQueueUuid(appointment, config);
  if (!destinationQueueUuid || destinationQueueUuid === config.triageRouting.queueUuid) {
    throw new Error('No existe una cola clínica de destino única para el servicio de esta cita.');
  }
  const serviceQueuesConfig = (await getConfig(serviceQueuesModuleName)) as unknown as ServiceQueuesRoutingConfig;

  return transitionQueueEntry({
    queueEntryToTransition: queueEntry.uuid,
    expectedSource: {
      patientUuid,
      visitUuid,
      queueUuid,
      priorityUuid: queueEntry.priority?.uuid,
      appointmentUuid,
      appointmentAttributeTypeUuid: config.appointmentVisitAttributeTypeUuid,
    },
    newQueue: destinationQueueUuid,
    newPriority: queueEntry.priority?.uuid,
    newStatus: serviceQueuesConfig.concepts.defaultStatusConceptUuid,
  });
}
