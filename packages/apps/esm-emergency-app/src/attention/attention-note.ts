import {
  buildTipoDxObs,
  type DiagnosisConcept,
  getCertaintyForTipo,
  getCie10MappedCode,
  parseTipoDxObs,
  toReadableDiagnosisName,
} from '@openmrs/esm-patient-common-lib';
import type { Config } from '../config-schema';

/** The texts of a note, in the order in which they are read. Each one has its concept in the configuration. */
export const noteTexts = [
  'visitReason',
  'illnessDuration',
  'symptoms',
  'illnessAccount',
  'history',
  'generalCondition',
  'consciousness',
  'skin',
  'physicalExam',
  'subjective',
  'objective',
  'diagnoses',
  'auxiliaryExams',
  'workPlan',
  'treatment',
  'destination',
  'referralFacility',
  'dischargeInstructions',
] as const;
export type NoteText = (typeof noteTexts)[number];

export const diagnosisTypes = ['presumptive', 'definitive', 'repeated'] as const;
export type DiagnosisType = (typeof diagnosisTypes)[number];

export const exitConditions = [
  'cured',
  'improved',
  'notTreated',
  'referred',
  'atOwnRequest',
  'escaped',
  'deceased',
] as const;
export type ExitCondition = (typeof exitConditions)[number];

/**
 * Where a patient goes when they leave the emergency service, as it is written in the record: the content has
 * no coded answers for it. Do not translate these texts, because the reports read them.
 */
export const destinationTexts = {
  discharge: 'Alta médica',
  hospitalization: 'Hospitalización',
  surgery: 'Centro quirúrgico',
  referral: 'Referencia a otro establecimiento',
  voluntaryDischarge: 'Retiro voluntario',
  escape: 'Fuga',
  death: 'Fallecimiento',
} as const;
export type Destination = keyof typeof destinationTexts;

/** The condition that comes with a destination. After a discharge, the professional chooses it. */
export const conditionByDestination: Partial<Record<Destination, ExitCondition>> = {
  referral: 'referred',
  voluntaryDischarge: 'atOwnRequest',
  escape: 'escaped',
  death: 'deceased',
};

/** A diagnosis of the CIE-10 catalog. The first one of a note is the main one. */
export interface NoteDiagnosis {
  conceptUuid: string;
  code?: string;
  name: string;
  type: DiagnosisType;
}

export interface NoteContent {
  condition?: ExitCondition;
  diagnoses: Array<NoteDiagnosis>;
  texts: Partial<Record<NoteText, string>>;
}

export interface AttentionNote extends NoteContent {
  uuid: string;
  authors: Array<string>;
  datetime: string;
}

export function toNoteDiagnosis(concept: DiagnosisConcept, type: DiagnosisType = 'presumptive'): NoteDiagnosis {
  return {
    conceptUuid: concept.uuid,
    code: getCie10MappedCode(concept),
    name: toReadableDiagnosisName(concept.display),
    type,
  };
}

export function formatDiagnosis({ code, name }: Pick<NoteDiagnosis, 'code' | 'name'>): string {
  return code ? `${code} - ${name}` : name;
}

/** An encounter with one of the notes of an emergency visit, as the server returns it. */
export interface NoteEncounter {
  uuid: string;
  encounterDatetime: string;
  encounterProviders?: Array<{ voided?: boolean; provider?: { person?: { display?: string } | null } | null }>;
  obs?: Array<{
    concept?: { uuid: string };
    formFieldNamespace?: string;
    formFieldPath?: string;
    value?: string | { uuid?: string } | null;
    voided?: boolean;
  }>;
  /** Only for who can read diagnoses. */
  diagnoses?: Array<{
    diagnosis?: { coded?: DiagnosisConcept | null };
    rank?: number;
    voided?: boolean;
  }>;
}

export const noteEncounterRepresentation = `custom:(${[
  'uuid,encounterDatetime',
  'encounterProviders:(voided,provider:(uuid,person:(uuid,display)))',
  'obs:(uuid,concept:(uuid),formFieldNamespace,formFieldPath,value,voided)',
  'diagnoses:(uuid,rank,voided,diagnosis:(coded:(uuid,display,names:(display,conceptNameType,locale))))',
].join(',')})`;

export function toAttentionNote(encounter: NoteEncounter, { attentionEncounter }: Config): AttentionNote {
  const { concepts, diagnosisTypes: typeConcepts, exitConditions: conditionConcepts } = attentionEncounter;
  const observations = (encounter.obs ?? []).filter(({ voided }) => !voided);
  const getValue = (conceptUuid: string) => observations.find(({ concept }) => concept?.uuid === conceptUuid)?.value;

  const texts: AttentionNote['texts'] = {};
  for (const name of noteTexts) {
    const text = getValue(concepts[`${name}Uuid` as const]);
    if (typeof text === 'string' && text) texts[name] = text;
  }

  const condition = getValue(conditionConcepts.conceptUuid);
  const typeByDiagnosis = parseTipoDxObs(observations);

  return {
    uuid: encounter.uuid,
    authors: (encounter.encounterProviders ?? [])
      .filter(({ voided }) => !voided)
      .map(({ provider }) => provider?.person?.display ?? '')
      .filter(Boolean),
    condition: exitConditions.find(
      (name) => typeof condition === 'object' && condition?.uuid === conditionConcepts[`${name}Uuid` as const],
    ),
    datetime: encounter.encounterDatetime,
    diagnoses: (encounter.diagnoses ?? [])
      .filter(({ diagnosis, voided }) => !voided && diagnosis?.coded)
      .sort((left, right) => (left.rank ?? 0) - (right.rank ?? 0))
      .map(({ diagnosis: { coded } }) =>
        toNoteDiagnosis(
          coded,
          diagnosisTypes.find((name) => typeConcepts[`${name}Uuid` as const] === typeByDiagnosis[coded.uuid]),
        ),
      ),
    texts,
  };
}

export interface NoteContext {
  patientUuid: string;
  providerUuid: string;
  visitUuid: string;
}

/** The encounter that records a note. The server gives it the date. */
export function toNoteEncounter(
  uuid: string,
  { condition, diagnoses, texts }: NoteContent,
  { patientUuid, providerUuid, visitUuid }: NoteContext,
  { attentionEncounter, emergencyLocationUuid }: Config,
) {
  const { concepts, diagnosisTypes: typeConcepts, exitConditions: conditionConcepts } = attentionEncounter;

  return {
    uuid,
    patient: patientUuid,
    visit: visitUuid,
    location: emergencyLocationUuid,
    encounterType: attentionEncounter.encounterTypeUuid,
    encounterProviders: [{ encounterRole: attentionEncounter.encounterRoleUuid, provider: providerUuid }],
    obs: [
      ...noteTexts.flatMap((name) => {
        const value = texts[name]?.trim();
        return value ? [{ concept: concepts[`${name}Uuid` as const], value }] : [];
      }),
      ...(condition
        ? [{ concept: conditionConcepts.conceptUuid, value: conditionConcepts[`${condition}Uuid` as const] }]
        : []),
      // The server only knows whether a diagnosis is confirmed. The chart reads the exact type from here.
      ...diagnoses.map(({ conceptUuid, type }) => ({
        ...buildTipoDxObs(typeConcepts.conceptUuid, conceptUuid, typeConcepts[`${type}Uuid` as const]),
        concept: typeConcepts.conceptUuid,
      })),
    ],
    // Sending them, even if there are none, takes a privilege that not everybody has.
    ...(diagnoses.length > 0 && {
      diagnoses: diagnoses.map(({ conceptUuid, type }, index) => ({
        patient: patientUuid,
        condition: null,
        diagnosis: { coded: conceptUuid },
        certainty: getCertaintyForTipo(typeConcepts[`${type}Uuid` as const], typeConcepts.definitiveUuid),
        rank: index === 0 ? 1 : 2,
      })),
    }),
  };
}

export type NewNoteEncounter = ReturnType<typeof toNoteEncounter>;
