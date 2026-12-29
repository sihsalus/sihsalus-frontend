import {
  type FetchResponse,
  openmrsFetch,
  restBaseUrl,
  useConfig,
  useOpenmrsFetchAll,
  usePatient,
} from '@openmrs/esm-framework';
import dayjs from 'dayjs';
import { useMemo } from 'react';
import useSWR from 'swr';

import type { ConfigObject } from '../../config-schema';
import type { Observation } from '../../types';
import { isSameForm, usePublishedForms } from '../../utils/published-forms';

interface CaseEncounterForm {
  uuid: string;
  name: string;
}

export interface CaseEncounter {
  uuid: string;
  encounterDatetime: string;
  form?: CaseEncounterForm | null;
  visit?: { visitType?: { display: string } } | null;
  encounterProviders?: Array<{ provider?: { person?: { display: string } } }>;
}

const encounterRepresentation =
  'custom:(uuid,encounterDatetime,form:(uuid,name),visit:(visitType:(display)),' +
  'encounterProviders:(provider:(person:(display))))';

const observationRepresentation =
  'custom:(uuid,obs:(uuid,display,value,concept:(uuid,display),groupMembers:(uuid,display,value,concept:(uuid,display))))';

export const getObservationsUrl = (encounterUuid: string) =>
  `${restBaseUrl}/encounter/${encounterUuid}?v=${observationRepresentation}`;

/** The configured follow-up forms and, among them, the ones that can be filled for the age of the patient. */
export function useCaseForms(patientUuid: string) {
  const { caseManagementForms } = useConfig<ConfigObject>();
  const { patient, isLoading: isLoadingPatient } = usePatient(patientUuid);
  const { findForm, error, isLoading } = usePublishedForms();
  const birthDate = patient?.birthDate;

  const forms = useMemo(
    () => caseManagementForms.map((entry) => ({ ...entry, published: findForm(entry.formUuid) })),
    [caseManagementForms, findForm],
  );

  const formsForPatient = useMemo(() => {
    const age = birthDate ? dayjs().diff(birthDate, 'year') : undefined;
    return forms.filter(
      ({ published, minAgeYears = 0, maxAgeYears = Number.POSITIVE_INFINITY }) =>
        published && (age === undefined || (age >= minAgeYears && age <= maxAgeYears)),
    );
  }, [birthDate, forms]);

  return { forms, formsForPatient, error, isLoading: isLoading || isLoadingPatient };
}

export type CaseForms = ReturnType<typeof useCaseForms>['forms'];

/** The title of the follow-up form that recorded an encounter, whichever version of the form it was. */
export function getCaseFormTitle(form: CaseEncounterForm | null | undefined, forms: CaseForms) {
  return forms.find(({ formUuid, published }) => isSameForm(form, formUuid) || isSameForm(form, published?.name))
    ?.title;
}

export function usePatientEncounters(patientUuid: string) {
  const { data, error, isLoading, mutate } = useOpenmrsFetchAll<CaseEncounter>(
    `${restBaseUrl}/encounter?patient=${patientUuid}&order=desc&v=${encounterRepresentation}`,
  );

  return { encounters: data, error, isLoading, mutate };
}

export function useEncounterObservations(encounterUuid: string) {
  const { data, error, isLoading } = useSWR<FetchResponse<{ obs?: Array<Observation> }>, Error>(
    getObservationsUrl(encounterUuid),
    openmrsFetch,
  );

  return { observations: data?.data?.obs, error, isLoading };
}

export function deleteEncounter(encounterUuid: string) {
  return openmrsFetch(`${restBaseUrl}/encounter/${encounterUuid}`, { method: 'DELETE' });
}
