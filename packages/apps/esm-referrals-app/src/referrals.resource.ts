import { fhirBaseUrl, openmrsFetch, restBaseUrl, toOmrsIsoString, useConfig } from '@openmrs/esm-framework';
import { useMemo } from 'react';
import useSWR from 'swr';

import type { ReferralsConfig } from './config-schema';
import type { Referral } from './types';

const pageLimit = 100;
const destinationSeparator = ' | ';

export class CounterReferralExistsError extends Error {}

function referenceId(reference: fhir.Reference | undefined) {
  return reference?.reference?.split('/').pop() ?? null;
}

function observationText(observation: fhir.Observation | undefined): string | null {
  const text =
    observation?.valueString ??
    observation?.valueCodeableConcept?.text ??
    observation?.valueCodeableConcept?.coding?.find(({ display }) => display)?.display;
  return text?.trim() || null;
}

function patientName(patient: fhir.Patient | undefined) {
  const name = patient?.name?.[0];
  return name?.text?.trim() || [...(name?.given ?? []), name?.family].filter(Boolean).join(' ') || null;
}

function patientIdentifier(patient: fhir.Patient | undefined) {
  const identifiers = patient?.identifier ?? [];
  const chosen =
    identifiers.find(({ type }) => /\bDNI\b/i.test(type?.text ?? '')) ??
    identifiers.find(({ use }) => use === 'official') ??
    identifiers[0];
  return chosen?.value ?? null;
}

export function mapReferrals(bundle: fhir.Bundle | undefined, concepts: ReferralsConfig['concepts']): Array<Referral> {
  const resources = bundle?.entry?.flatMap(({ resource }) => (resource ? [resource] : [])) ?? [];
  const patients = new Map(
    resources.filter((r): r is fhir.Patient => r.resourceType === 'Patient').map((patient) => [patient.id, patient]),
  );
  const observations = resources.filter((r): r is fhir.Observation => r.resourceType === 'Observation');

  return resources
    .filter((r): r is fhir.Encounter => r.resourceType === 'Encounter')
    .map((encounter) => {
      const own = observations.filter((o) => referenceId(encounterReference(o)) === encounter.id);
      const text = (concept: string) =>
        observationText(own.find(({ code }) => code?.coding?.some((coding) => coding.code === concept)));
      const patientUuid = referenceId(encounter.subject);
      const patient = patients.get(patientUuid ?? undefined);
      const [code, ...name] = (text(concepts.destination) ?? '').split(destinationSeparator);

      return {
        uuid: encounter.id ?? '',
        patientUuid,
        patientName: patientName(patient) ?? encounter.subject?.display ?? null,
        patientIdentifier: patientIdentifier(patient),
        date: encounter.period?.start ?? null,
        type: text(concepts.type),
        reason: text(concepts.reason),
        destination: (name.length ? name.join(destinationSeparator) : code).trim() || null,
        destinationCode: name.length ? code.trim() || null : null,
        specialty: text(concepts.otherSpecialty) ?? text(concepts.specialty),
        counterReferralResponse: text(concepts.counterReferralResponse),
        counterReferralCondition: text(concepts.counterReferralCondition),
      };
    });
}

/** FHIR R4 names it `encounter`; the ambient types still describe `context`. */
function encounterReference(observation: fhir.Observation) {
  return (observation as fhir.Observation & { encounter?: fhir.Reference }).encounter;
}

export function isAnswered(referral: Referral) {
  return Boolean(referral.counterReferralResponse);
}

export function useReferrals(since: string) {
  const { referralEncounterTypeUuid, concepts } = useConfig<ReferralsConfig>();
  const params = new URLSearchParams({
    type: referralEncounterTypeUuid,
    date: `ge${since}`,
    _sort: '-date',
    _count: String(pageLimit),
    _include: 'Encounter:patient',
    _revinclude: 'Observation:encounter',
  });
  const { data, error, isLoading, isValidating, mutate } = useSWR<{ data: fhir.Bundle }, Error>(
    `${fhirBaseUrl}/Encounter?${params.toString()}`,
    openmrsFetch,
  );
  const referrals = useMemo(() => mapReferrals(data?.data, concepts), [data, concepts]);

  return {
    referrals,
    /** The server holds more referrals than this page shows. */
    isPartial: Boolean(data?.data?.link?.some(({ relation }) => relation === 'next')),
    error,
    isLoading,
    isValidating,
    mutate,
  };
}

interface CounterReferral {
  encounterUuid: string;
  response: string;
  conditionUuid: string;
  concepts: ReferralsConfig['concepts'];
}

interface RecordedObs {
  uuid: string;
  voided?: boolean;
  concept?: { uuid?: string };
}

/**
 * Records the answer on the referral itself, so the patient's chart shows both together.
 *
 * Each value is posted to `/obs`: posting `obs` to an existing encounter makes the server replace
 * its whole set. The response goes last because it is what marks the referral as answered, so a
 * failure halfway leaves it pending and saving again completes it without duplicating the condition.
 */
export async function saveCounterReferral({ encounterUuid, response, conditionUuid, concepts }: CounterReferral) {
  const { data: encounter } = await openmrsFetch<{ patient?: { uuid?: string }; obs?: Array<RecordedObs> }>(
    `${restBaseUrl}/encounter/${encounterUuid}?v=custom:(uuid,patient:(uuid),obs:(uuid,voided,concept:(uuid)))`,
  );
  const recorded = (concept: string) => encounter.obs?.find((obs) => !obs.voided && obs.concept?.uuid === concept);
  if (recorded(concepts.counterReferralResponse)) {
    throw new CounterReferralExistsError();
  }

  const post = (url: string, body: Record<string, unknown>) =>
    openmrsFetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
  const newObs = (concept: string, value: string) => ({
    person: encounter.patient?.uuid,
    encounter: encounterUuid,
    concept,
    value,
    obsDatetime: toOmrsIsoString(new Date()),
  });

  const condition = recorded(concepts.counterReferralCondition);
  if (condition) {
    await post(`${restBaseUrl}/obs/${condition.uuid}`, { value: conditionUuid });
  } else {
    await post(`${restBaseUrl}/obs`, newObs(concepts.counterReferralCondition, conditionUuid));
  }
  await post(`${restBaseUrl}/obs`, newObs(concepts.counterReferralResponse, response.trim()));
}
