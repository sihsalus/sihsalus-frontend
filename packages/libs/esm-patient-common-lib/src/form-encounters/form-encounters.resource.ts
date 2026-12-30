import { type FetchResponse, openmrsFetch, restBaseUrl, useOpenmrsFetchAll, usePatient } from '@openmrs/esm-framework';
import dayjs from 'dayjs';
import { useMemo } from 'react';
import useSWR from 'swr';

import type { AnsweredObservation } from '../observations/observation-answer';
import { isSameForm, usePublishedForms } from './published-forms';

/** A form whose records are listed together with the ones of other forms. */
export interface FormEncountersEntry {
  /** What the user reads: the name of the form without its code. */
  title: string;
  /** The name of the published form, which is the same in all its versions, or its UUID. */
  formUuid: string;
  minAgeYears?: number;
  maxAgeYears?: number;
  /** When the form is only for women or only for men. */
  sex?: 'female' | 'male';
  /** For a form that is filled in from the page of its own programme: its records are listed, but it is not offered. */
  listedOnly?: boolean;
}

interface EncounterForm {
  uuid: string;
  name: string;
}

interface FormEncounter {
  uuid: string;
  encounterDatetime: string;
  form?: EncounterForm | null;
  visit?: { visitType?: { display: string } } | null;
  encounterProviders?: Array<{ provider?: { person?: { display: string } } }>;
}

export interface EncounterAnswer extends AnsweredObservation {
  uuid: string;
  groupMembers?: Array<EncounterAnswer> | null;
}

const encounterRepresentation =
  'custom:(uuid,encounterDatetime,form:(uuid,name),visit:(visitType:(display)),' +
  'encounterProviders:(provider:(person:(display))))';

const answerRepresentation =
  'custom:(uuid,obs:(uuid,display,value,concept:(uuid,display),groupMembers:(uuid,display,value,concept:(uuid,display))))';

export const getAnswersUrl = (encounterUuid: string) =>
  `${restBaseUrl}/encounter/${encounterUuid}?v=${answerRepresentation}`;

/** The forms that the server has published and, among them, the ones that can be filled in here for the patient. */
export function useFormEntries(entries: Array<FormEncountersEntry>, patientUuid: string) {
  const { patient, isLoading: isLoadingPatient } = usePatient(patientUuid);
  const { findForm, error, isLoading } = usePublishedForms();
  const birthDate = patient?.birthDate;
  const patientSex = patient?.gender;

  const forms = useMemo(
    () => entries.map((entry) => ({ ...entry, published: findForm(entry.formUuid) })),
    [entries, findForm],
  );

  const formsForPatient = useMemo(() => {
    const age = birthDate ? dayjs().diff(birthDate, 'year') : undefined;
    return forms.flatMap(
      ({ published, listedOnly, maxAgeYears = Number.POSITIVE_INFINITY, minAgeYears = 0, sex, title }) => {
        const isForAge = age === undefined || (age >= minAgeYears && age <= maxAgeYears);
        // Without a recorded sex the form is offered, and whoever attends the patient decides.
        const isForSex = !sex || !['female', 'male'].includes(patientSex ?? '') || sex === patientSex;
        return published && !listedOnly && isForAge && isForSex ? [{ title, uuid: published.uuid }] : [];
      },
    );
  }, [birthDate, forms, patientSex]);

  return { forms, formsForPatient, error, isLoading: isLoading || isLoadingPatient };
}

export type FormEntries = ReturnType<typeof useFormEntries>['forms'];

/** The title of the form that recorded an encounter, whichever version of the form it was. */
export function getFormTitle(form: EncounterForm | null | undefined, forms: FormEntries) {
  return forms.find(({ formUuid, published }) => isSameForm(form, formUuid) || isSameForm(form, published?.name))
    ?.title;
}

export function usePatientEncounters(patientUuid: string) {
  const { data, error, isLoading, mutate } = useOpenmrsFetchAll<FormEncounter>(
    `${restBaseUrl}/encounter?patient=${patientUuid}&order=desc&v=${encounterRepresentation}`,
  );

  return { encounters: data, error, isLoading, mutate };
}

export function useEncounterAnswers(encounterUuid: string) {
  const { data, error, isLoading } = useSWR<FetchResponse<{ obs?: Array<EncounterAnswer> }>, Error>(
    getAnswersUrl(encounterUuid),
    openmrsFetch,
  );

  return { answers: data?.data?.obs, error, isLoading };
}

export function deleteEncounter(encounterUuid: string) {
  return openmrsFetch(`${restBaseUrl}/encounter/${encounterUuid}`, { method: 'DELETE' });
}
