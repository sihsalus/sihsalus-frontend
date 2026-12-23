/**
 * Prepares the visit of a patient who arrives at the emergency service.
 *
 * The backend allows one open visit at a time, and triage is only saved in an emergency visit of
 * this service. A visit left open elsewhere is therefore closed first, once the professional agrees.
 */

import {
  type FetchResponse,
  openmrsFetch,
  restBaseUrl,
  showModal,
  showSnackbar,
  useConfig,
} from '@openmrs/esm-framework';
import {
  assertFreshPatientIsAlive,
  getActiveQueueEntriesForVisit,
  getQueueEntriesForVisit,
} from '@openmrs/esm-patient-common-lib';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import type { Config } from '../../config-schema';
import { MODALS } from '../../constants';
import { closeVisit, getServerDate } from '../../resources/emergency.resource';

export interface OpenVisit {
  uuid: string;
  visitType?: { uuid: string; display: string } | null;
  location?: { uuid: string; display: string } | null;
  startDatetime: string;
  stopDatetime?: string | null;
  attributes?: Array<{
    uuid: string;
    value?: unknown;
    attributeType?: { uuid?: string };
  }>;
  encounters?: Array<{ encounterDatetime?: string | null }>;
}

const openVisitRepresentation =
  'custom:(uuid,visitType:(uuid,display),location:(uuid,display),startDatetime,stopDatetime,attributes:(uuid,value,attributeType:(uuid)),encounters:(encounterDatetime))';

/** An emergency visit that started earlier and has nobody waiting was left open from another attention. */
const maxReusableVisitAge = 24 * 60 * 60 * 1000;

export const EMERGENCY_ADMINISTRATIVE_NOTES_PENDING = 'EMERGENCY_ADMINISTRATIVE_NOTES_PENDING';
export const EMERGENCY_VISIT_UUID_UNAVAILABLE = 'EMERGENCY_VISIT_UUID_UNAVAILABLE';
export const EMERGENCY_LOCATION_UNAVAILABLE = 'EMERGENCY_LOCATION_UNAVAILABLE';

function administrativeNotesPending(cause?: unknown) {
  return Object.assign(new Error('The emergency administrative notes could not be verified.', { cause }), {
    code: EMERGENCY_ADMINISTRATIVE_NOTES_PENDING,
  });
}

function fetchOpenVisits(patientUuid: string): Promise<FetchResponse<{ results: Array<OpenVisit> }>> {
  const params = new URLSearchParams({
    patient: patientUuid,
    includeInactive: 'false',
    v: openVisitRepresentation,
  });
  return openmrsFetch<{ results: Array<OpenVisit> }>(`${restBaseUrl}/visit?${params.toString()}`);
}

/** Asks whether to close a visit; closing the question in any other way means no. */
function confirmClosing(visit: OpenVisit): Promise<boolean> {
  return new Promise((resolve) => {
    let isConfirmed = false;
    const closeModal = showModal(
      MODALS.CLOSE_OTHER_VISIT,
      {
        closeModal: () => closeModal(),
        onConfirm: () => {
          isConfirmed = true;
          closeModal();
        },
        visit,
      },
      () => resolve(isConfirmed),
    );
  });
}

/** The last moment recorded in a visit, which cannot end before it. */
async function getLastRecordedTime(visit: OpenVisit): Promise<number> {
  const { data } = await getQueueEntriesForVisit(visit.uuid);
  const times = [
    visit.startDatetime,
    ...(visit.encounters ?? []).map(({ encounterDatetime }) => encounterDatetime),
    ...data.results.flatMap(({ startedAt, endedAt }) => [startedAt, endedAt]),
  ].map((time) => new Date(time ?? Number.NaN).valueOf());
  return Math.max(...times.filter(Number.isFinite));
}

export function useEmergencyVisit() {
  const { t } = useTranslation();
  const { emergencyLocationUuid, emergencyVisitTypeUuid, patientRegistration } = useConfig<Config>();
  const administrativeNotesAttributeTypeUuid = patientRegistration?.administrativeNotesVisitAttributeTypeUuid;

  const ensureAdministrativeNotes = useCallback(
    async (patientUuid: string, visit: Pick<OpenVisit, 'uuid' | 'attributes'>, administrativeNotes?: string) => {
      const value = administrativeNotes?.trim();
      const attributeTypeUuid = administrativeNotesAttributeTypeUuid;
      if (!value || !attributeTypeUuid) {
        return;
      }

      const matches = (attributes: OpenVisit['attributes']) =>
        attributes?.some(
          (attribute) =>
            attribute.attributeType?.uuid === attributeTypeUuid && String(attribute.value ?? '').trim() === value,
        ) ?? false;
      if (matches(visit.attributes)) {
        return;
      }

      const existing = visit.attributes?.find((attribute) => attribute.attributeType?.uuid === attributeTypeUuid);
      // The active-visit guard may precede this helper. Repeat it adjacent to
      // the attribute write because an update also mutates the visit record.
      await assertFreshPatientIsAlive(patientUuid);
      const url = existing
        ? `/ws/rest/v1/visit/${visit.uuid}/attribute/${existing.uuid}`
        : `/ws/rest/v1/visit/${visit.uuid}/attribute`;
      const body = existing ? { value } : { attributeType: attributeTypeUuid, value };
      let writeError: unknown;
      try {
        await openmrsFetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body,
        });
      } catch (error) {
        writeError = error;
      }

      let latestAttributes: OpenVisit['attributes'];
      try {
        const latest = await openmrsFetch<Pick<OpenVisit, 'attributes'>>(
          `/ws/rest/v1/visit/${visit.uuid}?v=custom:(attributes:(uuid,value,attributeType:(uuid)))`,
        );
        latestAttributes = latest.data?.attributes;
      } catch {
        if (writeError) {
          throw administrativeNotesPending(writeError);
        }
        throw administrativeNotesPending();
      }

      if (!matches(latestAttributes)) {
        throw administrativeNotesPending(writeError);
      }
    },
    [administrativeNotesAttributeTypeUuid],
  );

  /** The notes must not stop the attention: when they are not saved, the professional is told so. */
  const saveAdministrativeNotes = useCallback(
    async (patientUuid: string, visit: Pick<OpenVisit, 'uuid' | 'attributes'>, administrativeNotes?: string) => {
      try {
        await ensureAdministrativeNotes(patientUuid, visit, administrativeNotes);
      } catch (error) {
        if ((error as { code?: string })?.code !== EMERGENCY_ADMINISTRATIVE_NOTES_PENDING) {
          throw error;
        }
        showSnackbar({
          title: t('visitCreatedAdministrativeNotesPending', 'Visita creada, observación pendiente'),
          subtitle: t(
            'couldNotSaveAdministrativeNotes',
            'No se pudo guardar la observación administrativa de emergencia',
          ),
          kind: 'warning',
        });
      }
    },
    [ensureAdministrativeNotes, t],
  );

  const createEmergencyVisit = useCallback(
    async (patientUuid: string, start: Date, administrativeNotes?: string): Promise<string> => {
      if (!emergencyLocationUuid) {
        throw Object.assign(new Error('The emergency location is not configured.'), {
          code: EMERGENCY_LOCATION_UNAVAILABLE,
        });
      }

      // Keep the authoritative check adjacent to the visit write so a death
      // concurrent with the earlier active-visit lookup cannot create care.
      await assertFreshPatientIsAlive(patientUuid);
      const response = await openmrsFetch<{ uuid?: string }>('/ws/rest/v1/visit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: {
          patient: patientUuid,
          visitType: emergencyVisitTypeUuid,
          location: emergencyLocationUuid,
          startDatetime: start.toISOString(),
        },
      });

      const visitUuid = response.data?.uuid;
      if (!visitUuid) {
        throw Object.assign(new Error('The emergency visit response did not include a UUID.'), {
          code: EMERGENCY_VISIT_UUID_UNAVAILABLE,
        });
      }
      await saveAdministrativeNotes(patientUuid, { uuid: visitUuid, attributes: [] }, administrativeNotes);
      return visitUuid;
    },
    [emergencyLocationUuid, emergencyVisitTypeUuid, saveAdministrativeNotes],
  );

  /** The visit of this same attention, when somebody already registered the patient's arrival. */
  const findCurrentVisit = useCallback(
    async (openVisits: Array<OpenVisit>, now: Date): Promise<OpenVisit | null> => {
      for (const visit of openVisits) {
        if (visit.visitType?.uuid === emergencyVisitTypeUuid && visit.location?.uuid === emergencyLocationUuid) {
          const isRecent = now.valueOf() - new Date(visit.startDatetime).valueOf() < maxReusableVisitAge;
          if (isRecent || (await getActiveQueueEntriesForVisit(visit.uuid)).data.results.length > 0) {
            return visit;
          }
        }
      }
      return null;
    },
    [emergencyLocationUuid, emergencyVisitTypeUuid],
  );

  /**
   * Returns the visit to use, or null when the professional decides not to close another open visit.
   *
   * @param arrivalDatetime - When the patient arrived. By default, now.
   */
  const getOrCreateEmergencyVisit = useCallback(
    async (patientUuid: string, arrivalDatetime?: string, administrativeNotes?: string): Promise<string | null> => {
      const response = await fetchOpenVisits(patientUuid);
      const openVisits = (response.data?.results ?? []).filter(({ stopDatetime }) => !stopDatetime);
      // The computer's clock may be fast, and nothing can be recorded in a visit that starts in the future.
      const now = getServerDate(response);

      const currentVisit = await findCurrentVisit(openVisits, now);
      if (currentVisit) {
        // Reusing a visit continues care just like creating one. Do not trust
        // the patient state embedded in a previously rendered workflow.
        await assertFreshPatientIsAlive(patientUuid);
        await saveAdministrativeNotes(patientUuid, currentVisit, administrativeNotes);
        return currentVisit.uuid;
      }

      for (const visit of openVisits) {
        if (!(await confirmClosing(visit))) {
          return null;
        }
      }

      const arrival = arrivalDatetime ? new Date(arrivalDatetime) : now;
      let start = Math.min(arrival.valueOf(), now.valueOf());
      for (const visit of openVisits) {
        const stop = Math.max(start - 1000, await getLastRecordedTime(visit));
        await closeVisit(visit.uuid, new Date(stop));
        start = Math.max(start, stop + 1000);
      }

      return createEmergencyVisit(patientUuid, new Date(start), administrativeNotes);
    },
    [createEmergencyVisit, findCurrentVisit, saveAdministrativeNotes],
  );

  return { getOrCreateEmergencyVisit };
}
