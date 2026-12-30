export interface Relationship {
  uuid: string;
  personA: Person;
  personB: Person;
  relationshipType: {
    uuid: string;
    aIsToB: string;
    bIsToA: string;
    /** In sihsalus-content the relationship type weight encodes the consanguinity degree (0 = none). */
    weight?: number | null;
  };
  startDate: string | null;
  endDate: string | null;
}

/** Somebody who may need care because of the patient, with what was written about them. */
export interface Contact {
  uuid: string;
  /** Age in years, or the one at death. */
  age: number | null;
  baselineHIVStatus: string | null;
  /** Consanguinity degree from the relationship type weight (0 = no consanguinity). */
  consanguinityDegree: number;
  contact: string | null;
  /** Null when nobody asked for it. */
  dataConsent: boolean | null;
  dead: boolean;
  endDate: string | null;
  gender: string;
  ipvOutcome: string | null;
  /** Whether the related person is a Patient (has a clinical record) or only a Person. */
  isPatient: boolean;
  livingWithClient: string | null;
  name: string;
  /**
   * UUID usable against patient-only APIs (chart links, FHIR Observation, programs).
   * Null when the relative is a plain Person without a patient record — a Person uuid
   * must never be passed to patient endpoints as if it were a patient.
   */
  patientUuid: string | null;
  personContactCreated: string | null;
  pnsAproach: string | null;
  relationshipType: string;
  relativeUuid: string;
  startDate: string | null;
}

export interface Person {
  uuid: string;
  age: number | null;
  dead: boolean;
  display: string;
  gender: string;
  /** Exposed by the REST custom representation; distinguishes Patient from plain Person. */
  isPatient?: boolean;
  attributes: Array<{
    uuid: string;
    display: string;
    /** The server gives the concept itself when the answer is coded. */
    value: string | { display?: string; uuid: string } | null;
    attributeType: { uuid: string };
  }>;
}

export interface RelationShipType {
  uuid: string;
  displayAIsToB: string;
  displayBIsToA: string;
  weight?: number | null;
}

export interface Enrollment {
  uuid: string;
  program: {
    name: string;
    uuid: string;
  };
}

export interface HTSEncounter {
  uuid: string;
  display: string;
  encounterDatetime: string;
  obs: Array<{
    uuid: string;
    display: string;
    value: {
      uuid: string;
      display: string;
    };
  }>;
}
