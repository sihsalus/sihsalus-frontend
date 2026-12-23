import { type OpenmrsResource, type Session } from '@openmrs/esm-framework';

import { type RegistrationConfig } from '../config-schema';

import { type SavePatientTransactionManager } from './form-manager';

interface NameValue {
  uuid: string;
  preferred: boolean;
  givenName: string;
  middleName: string;
  familyName: string;
  familyName2: string;
}

export interface AttributeValue {
  attributeType: string;
  uuid?: string;
  value: string;
}

/**
 * Patient Identifier data as it is fetched and composed from the APIs.
 */
export interface FetchedPatientIdentifierType {
  description?: string;
  display?: string;
  name: string;
  required: boolean;
  uuid: string;
  fieldName: string;
  format: string;
  isPrimary: boolean;
  /** See: https://github.com/openmrs/openmrs-core/blob/e3fb1ac0a052aeff0f957a150731757dd319693b/api/src/main/java/org/openmrs/PatientIdentifierType.java#L41 */
  uniquenessBehavior: undefined | null | 'UNIQUE' | 'NON_UNIQUE' | 'LOCATION';
  /**
   * OpenMRS defines whether an identifier type uses a Location. The server is
   * authoritative here: callers must not infer this from its name or whether a
   * session UPSS happens to be selected.
   */
  locationBehavior?: string | null;
}

export interface PatientIdentifierValue {
  identifierUuid?: string;
  identifierTypeUuid: string;
  initialValue: string;
  identifierValue: string;
  identifierName: string;
  selectedSource: IdentifierSource;
  autoGeneration?: boolean;
  preferred: boolean;
  required: boolean;
}

/**
 * Extends the `FetchedPatientIdentifierType` with aggregated data.
 */
export interface PatientIdentifierType extends FetchedPatientIdentifierType {
  identifierSources: Array<IdentifierSource>;
  autoGenerationSource?: IdentifierSource;
  checked?: boolean;
  source?: IdentifierSource;
}

export interface IdentifierSource {
  uuid: string;
  name: string;
  autoGenerationOption?: IdentifierSourceAutoGenerationOption;
}

export interface IdentifierSourceAutoGenerationOption {
  manualEntryEnabled: boolean;
  automaticGenerationEnabled: boolean;
}

export interface PatientIdentifier {
  uuid?: string;
  identifier: string;
  identifierType?: string;
  location?: string;
  preferred?: boolean;
}

export interface PatientRegistration {
  id?: number;
  /**
   * The preliminary patient in the FHIR format.
   */
  fhirPatient: fhir.Patient;
  /**
   * Internal data collected by patient-registration. Required for later syncing and editing.
   * Not supposed to be used outside of this module.
   */
  _patientRegistrationData: {
    isNewPatient: boolean;
    formValues: FormValues;
    patientUuidMap: PatientUuidMapType;
    initialAddressFieldValues: Record<string, unknown>;
    capturePhotoProps: CapturePhotoProps | null;
    currentLocation: string;
    identifierTypes: Array<PatientIdentifierType>;
    initialIdentifierValues: FormValues['identifiers'];
    currentUser: Session;
    config: RegistrationConfig;
    savePatientTransactionManager: SavePatientTransactionManager;
  };
}

export type Relationship = {
  relationshipType: string;
  personA: string;
  personB: string;
};

export type Patient = {
  uuid: string;
  identifiers: Array<PatientIdentifier>;
  person: {
    uuid: string;
    names: Array<NameValue>;
    gender: string;
    birthdate: string;
    birthdateEstimated: boolean;
    attributes: Array<AttributeValue>;
    addresses: Array<PatientAddress>;
    dead: boolean;
    deathDate?: string;
    causeOfDeath?: string;
  };
};

export type PatientAddress = Partial<Record<AddressProperties, string>> & {
  uuid?: string;
  preferred?: boolean;
};

export interface Encounter {
  encounterDatetime?: Date;
  patient: string;
  encounterType: string;
  location: string;
  encounterProviders: Array<{
    provider: string;
    encounterRole: string;
  }>;
  form: string;
  obs: Array<{
    concept: string | OpenmrsResource;
    value: string | number | OpenmrsResource;
  }>;
}

export interface RelationshipValue {
  clientId?: string;
  relatedPersonName?: string;
  relatedPersonAge?: number;
  relatedPersonBirthdate?: string;
  relatedPersonBirthdateEstimated?: boolean;
  relatedPersonUuid: string;
  relation?: string;
  relationshipType: string;
  /**
   * Defines the action to be taken on the existing relationship
   * @kind ADD -> adds a new relationship
   * @kind UPDATE -> updates an existing relationship
   * @kind DELETE -> deletes an existing relationship
   * @kind undefined -> no operation on the existing relationship
   */
  action?: 'ADD' | 'UPDATE' | 'DELETE';
  /**
   * Value kept for restoring initial relationshipType value
   */
  initialrelationshipTypeValue?: string;
  uuid?: string;
  /**
   * Marks this family link as the patient's primary responsible person. It is
   * persisted as the companion relationship consumed by the existing backend flows.
   */
  isCompanion?: boolean;
  /**
   * UUID of the persisted primary-responsible relationship, if any, so it can
   * be deleted when the person is unmarked while editing.
   */
  companionRelationshipUuid?: string;
  /**
   * Pending responsible person to create at form submit. The person is created right
   * before its relationship so that abandoning the registration never leaves an
   * orphaned person without a relationship in the database.
   */
  newPerson?: NewResponsiblePersonValues;
}

export interface NewResponsiblePersonValues {
  givenName: string;
  middleName: string;
  familyName: string;
  familyName2: string;
  gender: string;
  birthdate?: Date | string;
  birthdateEstimated?: boolean;
  estimatedAge: string;
  phone: string;
  mobilePhone?: string;
  address: Partial<Record<AddressProperties, string>> | string;
  relationshipType: string;
  documentTypeConceptUuid?: string;
  documentNumber?: string;
}

export interface FormValues {
  additionalFamilyName: string;
  additionalFamilyName2: string;
  additionalGivenName: string;
  additionalMiddleName: string;
  addNameInLocalLanguage: boolean;
  address: {
    [addressField: string]: string;
  };
  birthAddress?: {
    [addressField: string]: string;
  };
  attributes?: {
    [attributeTypeUuid: string]: string;
  };
  birthdate: Date | string;
  birthdateEstimated: boolean;
  deathCause: string;
  deathDate: string | Date;
  deathTime: string;
  deathTimeFormat: 'AM' | 'PM';
  familyName: string;
  familyName2: string;
  gender: string;
  givenName: string;
  identifiers: {
    [identifierFieldName: string]: PatientIdentifierValue;
  };
  isDead: boolean;
  middleName: string;
  monthsEstimated: number | '';
  nonCodedCauseOfDeath: string;
  obs?: {
    [conceptUuid: string]: string;
  };
  patientUuid: string;
  /**
   * When set, submitting the form promotes this existing person to patient instead of
   * creating a new one. `patientUuid` must hold the same UUID so the promoted patient
   * keeps the person's identity.
   */
  personUuidToPromote?: string;
  relationships: Array<RelationshipValue>;
  telephoneNumber: string;
  yearsEstimated: number | '';
}

export interface PatientUuidMapType {
  [attributeKey: `attribute.${string}`]: string | undefined;
  additionalNameUuid?: string;
  birthAddressUuid?: string;
  preferredNameUuid?: string;
  preferredAddressUuid?: string;
}

export interface CapturePhotoProps {
  imageData: string;
  dateTime: string;
}

export interface AddressValidationSchemaType {
  name: string;
  label: string;
  regex: RegExp;
  regexFormat: string;
}

export interface CodedPersonAttributeConfig {
  personAttributeUuid: string;
  conceptUuid: string;
}

export interface TextBasedPersonAttributeConfig {
  personAttributeUuid: string;
  validationRegex: string;
}
export interface PatientIdentifierResponse {
  uuid: string;
  identifier: string;
  preferred: boolean;
  identifierType: {
    uuid: string;
    required: boolean;
    name: string;
  };
}
export interface PersonAttributeTypeResponse {
  uuid: string;
  display: string;
  name: string;
  description: string;
  format: string;
}

export interface PersonAttributeResponse {
  display: string;
  uuid: string;
  value:
    | string
    | {
        uuid: string;
        display: string;
      };
  attributeType: {
    display: string;
    uuid: string;
    format: 'org.openmrs.Concept' | string;
  };
}

export interface ConceptResponse {
  uuid: string;
  display: string;
  datatype: {
    uuid: string;
    display: string;
  };
  answers: Array<ConceptAnswers>;
  setMembers: Array<ConceptAnswers>;
}

export interface ConceptAnswers {
  display: string;
  uuid: string;
  names?: Array<{ name: string; voided: boolean }>;
  mappings?: Array<{
    conceptMapType?: { name?: string };
    conceptReferenceTerm?: {
      code?: string;
      retired?: boolean;
      conceptSource?: { name?: string; retired?: boolean };
    };
  }>;
  code?: string;
  synonyms?: Array<string>;
  codeMappingStatus?: 'mapped' | 'unmapped' | 'ambiguous';
}

export type AddressProperties =
  | 'cityVillage'
  | 'stateProvince'
  | 'countyDistrict'
  | 'postalCode'
  | 'country'
  | 'address1'
  | 'address2'
  | 'address3'
  | 'address4'
  | 'address5'
  | 'address6'
  | 'address7'
  | 'address8'
  | 'address9'
  | 'address10'
  | 'address11'
  | 'address12'
  | 'address13'
  | 'address14'
  | 'address15';

export type ExtensibleAddressProperties = { [p in AddressProperties]?: string } | null;

export interface AddressTemplate {
  displayName: string | null;
  codeName: string | null;
  country: string | null;
  lines: Array<
    Array<{
      isToken: 'IS_NOT_ADDR_TOKEN' | 'IS_ADDR_TOKEN';
      displayText: string;
      codeName?: AddressProperties;
      displaySize?: string;
    }>
  > | null;
  lineByLineFormat: Array<string> | null;
  nameMappings: ExtensibleAddressProperties;
  sizeMappings: ExtensibleAddressProperties;
  elementDefaults: ExtensibleAddressProperties;
  elementRegex: ExtensibleAddressProperties;
  elementRegexFormats: ExtensibleAddressProperties;
  requiredElements: Array<AddressProperties> | null;
}

// https://rest.openmrs.org/#address-template
export interface RestAddressTemplate {
  uuid: string;
  description: string;
  property: string;
  display: string;
  value: string;
}
