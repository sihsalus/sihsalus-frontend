export type OpenmrsConcept = {
  uuid: string;
  display: string;
  setMembers?: Array<OpenmrsConcept>;
  answers?: Array<OpenmrsConcept>;
};

export type Code = {
  code: string;
  system?: string;
  display: string;
};

export type Reference = {
  type: string;
  reference: string;
};

export interface FHIRImmunizationResource {
  resourceType: 'Immunization';
  status: 'completed' | 'not-done' | 'entered-in-error';
  statusReason?: { text?: string };
  id?: string;
  vaccineCode: { coding: Array<Code> };
  patient: Reference | null;
  encounter: Reference | null;
  occurrenceDateTime: string;
  recorded?: string;
  expirationDate?: string;
  extension?: Array<{
    url: string;
    valueDateTime?: string;
    valueString?: string;
  }>;
  note?: Array<{ text: string }>;
  location?: Reference | null;
  performer?: Array<{ actor: Reference | null }>;
  manufacturer?: { display: string };
  lotNumber?: string;
  protocolApplied?: Array<{ doseNumberPositiveInt: number; series?: string }>;
}

export type FhirImmunizationConceptMappings = {
  immunizationResourceConcept: string;
  vaccineConcept: string;
  vaccinationDateConcept: string;
  doseNumberConcept: string;
  manufacturerConcept: string;
  lotNumberConcept: string;
  expirationDateConcept: string;
  commentConcept: string;
  nextDoseDateConcept: string;
};

export type FhirImmunizationConceptMappingKey = keyof FhirImmunizationConceptMappings;

export type FHIRImmunizationBundleEntry = {
  fullUrl: string;
  resource: FHIRImmunizationResource;
};

export type FHIRImmunizationBundle = {
  resourceType: 'Bundle';
  entry: Array<FHIRImmunizationBundleEntry>;
};

export type ImmunizationSequence = {
  sequenceLabel: string;
  sequenceNumber: number;
  intervalInDaysAfterPreviousDose?: number;
  minAgeInMonths?: number;
  minAgeInDays?: number;
  maxAgeInDays?: number;
  /** Age (months plus days) from which the norm no longer allows the dose, even as catch-up. */
  catchUpEndsAtMonths?: number;
  catchUpEndsAtDays?: number;
  /** Age from which the norm gives the dose again, such as hepatitis B in older people. */
  allowedAgainFromMonths?: number;
  /** The dose is given once a year; the child schedule has one row per year until this age. */
  yearlyUntilMonths?: number;
  /** Case in which the norm gives the dose. Without a record it is conditional, never missing. */
  condition?: string;
  minsaLabel?: string;
  minsaPopulation?: string;
};

export type ImmunizationSequenceDefinition = {
  vaccineConceptUuid: string;
  /** Other products whose dose with the same number counts for this schedule. */
  equivalentVaccineUuids?: Array<string>;
  /** Shortest interval the norm accepts between two doses of this vaccine. */
  minIntervalInDays?: number;
  /** Given the same day as the other live parenteral vaccines, or at least a month apart. */
  isLiveParenteral?: boolean;
  /** Short catch-up guidance shown while recording the vaccine. */
  catchUpNote?: string;
  sequences: Array<ImmunizationSequence>;
};

export type ImmunizationWidgetConfigObject = {
  minsaReference?: {
    nts: string;
    approvedBy: string;
    latestModification: string;
    vaccineCount: number;
    protectedDiseaseCount: number;
    notes?: string;
  };
  immunizationConceptSet: string;
  fhirConceptMappings: Partial<FhirImmunizationConceptMappings>;
  supplementalVaccines?: Array<{
    uuid: string;
    display: string;
    minsaCategory?: string;
  }>;
  sequenceDefinitions: Array<ImmunizationSequenceDefinition>;
};
