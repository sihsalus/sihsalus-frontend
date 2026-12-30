import { openmrsFetch, restBaseUrl, useConfig } from '@openmrs/esm-framework';
import {
  assertFreshPatientIsAlive,
  endActiveQueueEntries,
  fetchDiagnosisConceptByUuid,
} from '@openmrs/esm-patient-common-lib';
import { useState } from 'react';
import useSWR from 'swr';
import type { Config } from '../config-schema';
import { closeVisit } from '../resources/emergency.resource';
import {
  type AttentionNote,
  type NewNoteEncounter,
  type NoteDiagnosis,
  type NoteEncounter,
  noteEncounterRepresentation,
  toAttentionNote,
  toNoteDiagnosis,
} from './attention-note';

/** Somebody else has already closed the visit: the server does not accept more notes in it. */
export class VisitEndedError extends Error {
  constructor() {
    super('The emergency visit has already ended.');
    this.name = 'VisitEndedError';
  }
}

/** The connection failed and nobody knows whether the server has the note. */
export class UnconfirmedNoteError extends Error {
  constructor() {
    super('The emergency note may or may not have been saved.');
    this.name = 'UnconfirmedNoteError';
  }
}

/** The diagnoses of an encounter do not always come with the names of their concept, where the code is. */
async function addMissingCode(diagnosis: NoteDiagnosis): Promise<NoteDiagnosis> {
  if (diagnosis.code) return diagnosis;
  try {
    return toNoteDiagnosis(await fetchDiagnosisConceptByUuid(diagnosis.conceptUuid), diagnosis.type);
  } catch {
    return diagnosis;
  }
}

/** The notes of a visit, the last one first. */
export async function fetchAttentionNotes(
  patientUuid: string,
  visitUuid: string,
  config: Config,
): Promise<Array<AttentionNote>> {
  const searchParams = new URLSearchParams({
    patient: patientUuid,
    visit: visitUuid,
    encounterType: config.attentionEncounter.encounterTypeUuid,
    v: noteEncounterRepresentation,
  });
  const { data } = await openmrsFetch<{ results: Array<NoteEncounter> }>(
    `${restBaseUrl}/encounter?${searchParams.toString()}`,
    { cache: 'no-store' },
  );
  const notes = data.results
    .map((encounter) => toAttentionNote(encounter, config))
    .sort((left, right) => new Date(right.datetime).valueOf() - new Date(left.datetime).valueOf());

  return Promise.all(
    notes.map(async (note) => ({ ...note, diagnoses: await Promise.all(note.diagnoses.map(addMissingCode)) })),
  );
}

/** Reads the notes every time the form is opened, and only then, so that they never change under the user. */
export function useAttentionNotes(patientUuid: string, visitUuid?: string) {
  const config = useConfig<Config>();
  const [openedOn] = useState(() => Date.now());

  return useSWR<Array<AttentionNote>, Error>(
    visitUuid ? ['emergency-attention-notes', visitUuid, openedOn] : null,
    () => fetchAttentionNotes(patientUuid, visitUuid, config),
    { revalidateOnFocus: false, revalidateOnReconnect: false, shouldRetryOnError: false },
  );
}

async function isNoteSaved(noteUuid: string): Promise<boolean> {
  try {
    await openmrsFetch(`${restBaseUrl}/encounter/${noteUuid}?v=custom:(uuid)`, { cache: 'no-store' });
    return true;
  } catch (error) {
    if ((error as { response?: Response })?.response?.status === 404) return false;
    throw new UnconfirmedNoteError();
  }
}

/**
 * Saves a note. If the answer of the server is lost, it asks for the note before saying that it was not saved.
 *
 * @param mayBeSaved - After an `UnconfirmedNoteError`, call it again with the same note and this in true.
 */
export async function saveAttentionNote(note: NewNoteEncounter, mayBeSaved = false) {
  if (mayBeSaved && (await isNoteSaved(note.uuid))) return;

  const { data: visit } = await openmrsFetch<{ stopDatetime?: string | null }>(
    `${restBaseUrl}/visit/${note.visit}?v=custom:(uuid,stopDatetime)`,
    { cache: 'no-store' },
  );
  if (visit.stopDatetime) throw new VisitEndedError();
  await assertFreshPatientIsAlive(note.patient);

  try {
    await openmrsFetch(`${restBaseUrl}/encounter`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: note,
    });
  } catch (error) {
    if (!(await isNoteSaved(note.uuid))) throw error;
  }
}

/**
 * Takes a patient out of the emergency service: of its queues and, if it is an emergency visit, of the visit.
 * After a failure it can be called again, because it only does what is missing.
 */
export async function recordExit(
  visit: { uuid: string; visitType?: { uuid: string } },
  { closeVisitOnDisposition, emergencyLocationUuid, emergencyVisitTypeUuid }: Config,
) {
  const searchParams = new URLSearchParams({
    visit: visit.uuid,
    location: emergencyLocationUuid,
    isEnded: 'false',
    v: 'custom:(uuid)',
  });
  const { data } = await openmrsFetch<{ results: Array<{ uuid: string }> }>(
    `${restBaseUrl}/queue-entry?${searchParams.toString()}`,
    { cache: 'no-store' },
  );
  await endActiveQueueEntries(data.results);

  // A visit of another service, such as a hospital stay, goes on after the emergency attention.
  if (closeVisitOnDisposition && visit.visitType?.uuid === emergencyVisitTypeUuid) {
    await closeVisit(visit.uuid);
  }
}
