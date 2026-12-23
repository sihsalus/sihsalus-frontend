import {
  ACCREDITATION_CHECKED_AT_PERSON_ATTRIBUTE_TYPE_UUID,
  ACCREDITATION_STATUS_PERSON_ATTRIBUTE_TYPE_UUID,
  INSURANCE_CODE_PERSON_ATTRIBUTE_TYPE_UUID,
  INSURANCE_TYPE_PERSON_ATTRIBUTE_TYPE_UUID,
  SELF_FINANCED_CONCEPT_UUID,
  SIS_ACCREDITATION_ACTIVE_CONCEPT_UUID,
  SIS_ACCREDITATION_INACTIVE_CONCEPT_UUID,
  SIS_ACCREDITATION_NOT_CONSULTED_CONCEPT_UUID,
  SIS_ACCREDITATION_PENDING_CONCEPT_UUID,
  SIS_CONCEPT_UUID,
} from '@openmrs/esm-patient-common-lib';
import { type FieldDefinition, type RegistrationConfig, type SectionDefinition } from '../config-schema';

export const peruDniPatientIdentifierTypeUuid = '550e8400-e29b-41d4-a716-446655440001';
export const peruCarnetExtranjeriaPatientIdentifierTypeUuid = '550e8400-e29b-41d4-a716-446655440002';
export const peruPassportPatientIdentifierTypeUuid = '550e8400-e29b-41d4-a716-446655440003';
export const peruOtherPatientIdentifierTypeUuid = '550e8400-e29b-41d4-a716-446655440004';
export const peruDiePatientIdentifierTypeUuid = '8d793bee-c2cc-11de-8d13-0010c6dffd0f';
export const peruMedicalRecordPatientIdentifierTypeUuid = '05a29f94-c0ed-11e2-94be-8c13b969e334';
export const peruCnvPatientIdentifierTypeUuid = '8d79403a-c2cc-11de-8d13-0010c6dffd0f';
// Correlativo de recetas: sihsalus-content indica que no se asigna en el registro de pacientes.
export const peruPrescriptionPatientIdentifierTypeUuid = '0b1f2c3d-4e5a-4b6c-8d7e-9f0a1b2c3d4e';
export const peruSisIdnumregPatientIdentifierTypeUuid = '6ff8b876-0aea-4219-b03f-dfc428ae05f4';
export const peruSisContractPatientIdentifierTypeUuid = '406574d4-396a-4787-9c4e-0bbfa30de39f';
export const peruSisTemporaryPatientIdentifierTypeUuid = '97d1a1f2-6b38-4319-9ea2-46a8763ad671';
export const peruTemporaryAffiliationPatientIdentifierTypeUuid = '68a90c20-eec8-433a-aa92-83e549d801db';
export const peruInsuranceTypeAttributeTypeUuid = INSURANCE_TYPE_PERSON_ATTRIBUTE_TYPE_UUID;
export const peruInsuranceCodeAttributeTypeUuid = INSURANCE_CODE_PERSON_ATTRIBUTE_TYPE_UUID;
export const peruInsuranceAccreditationStatusAttributeTypeUuid = ACCREDITATION_STATUS_PERSON_ATTRIBUTE_TYPE_UUID;
export const peruInsuranceAccreditationCheckedAtAttributeTypeUuid = ACCREDITATION_CHECKED_AT_PERSON_ATTRIBUTE_TYPE_UUID;
export const peruInsuranceAccreditationActiveConceptUuid = SIS_ACCREDITATION_ACTIVE_CONCEPT_UUID;
export const peruInsuranceAccreditationInactiveConceptUuid = SIS_ACCREDITATION_INACTIVE_CONCEPT_UUID;
export const peruInsuranceAccreditationPendingConceptUuid = SIS_ACCREDITATION_PENDING_CONCEPT_UUID;
export const peruInsuranceAccreditationNotConsultedConceptUuid = SIS_ACCREDITATION_NOT_CONSULTED_CONCEPT_UUID;
// Concepto "SIS" (respuesta del set canónico "Tipo de seguro" 6b932638-…) en sihsalus-content.
export const peruInsuranceSisConceptUuid = SIS_CONCEPT_UUID;
// Concepto canónico "Particular / sin seguro" del catálogo IAFAS provisionado
// por sihsalus-content#163, presentado al usuario como "Autofinanciamiento".
// A diferencia de otras IAFAS, no admite número de póliza/afiliación ni datos
// de acreditación SIS.
export const peruInsuranceSelfFinancingConceptUuid = SELF_FINANCED_CONCEPT_UUID;
// Legacy concept incorrectly exposed as a top-level financer. It represents
// the SIS plan/product question, not an IAFAS.
export const peruLegacySisPlanConceptUuid = 'b76a9a24-4905-4132-a215-8a567281852a';
// Concepto "Producto SIS" (pregunta coded con los planes SIS como respuestas) en sihsalus-content.
// Sobrescribible vía config `sisVerification.productConceptUuid`.
export const peruSisProductConceptUuid = '72b9edbf-1ec8-4b1a-8957-b1597aab8757';
// Person attributes SETISIS (sihsalus-content, personattributetypes.csv):
// "Descripción de Tipo de Seguro SIS" y "Nombre EESS SIS".
export const peruSisTypeDescriptionAttributeTypeUuid = '4bf4517f-38f4-44a2-a6c4-52b2e797034a';
export const peruSisEessNameAttributeTypeUuid = '2b0382d9-5f7c-425d-ad6e-a4489dafd2f5';
// Person attribute "Método de Verificación de Seguro" (sihsalus-content #167).
// FreeText con valores acordados: manual-web | setisis | siteds | siasis-adt.
// `siasis-adt` identifica la confirmación explícita de un código E emitido o
// consultado en SIASIS durante el alta/edición administrativa actual.
export const peruInsuranceVerificationMethodAttributeTypeUuid = 'bc1e5c92-e46a-4bc9-8cba-d9093a0eb659';

/** SETISIS attributes whose meaning is exclusive to SIS. */
export const peruSisOnlyAttributeTypeUuids: ReadonlyArray<string> = [
  peruSisTypeDescriptionAttributeTypeUuid,
  peruSisEessNameAttributeTypeUuid,
];

/** Generic accreditation attributes, also valid for other IAFAS via SITEDS. */
export const peruInsuranceAccreditationAttributeTypeUuids: ReadonlyArray<string> = [
  peruInsuranceAccreditationStatusAttributeTypeUuid,
  peruInsuranceAccreditationCheckedAtAttributeTypeUuid,
  peruInsuranceVerificationMethodAttributeTypeUuid,
];

/** Values tied to the selected financer and invalid for self-financing. */
export const peruFinancerDependentAttributeTypeUuids: ReadonlyArray<string> = [
  peruInsuranceCodeAttributeTypeUuid,
  ...peruInsuranceAccreditationAttributeTypeUuids,
  ...peruSisOnlyAttributeTypeUuids,
];

export function isPeruSisFinancer(insuranceType: string | undefined) {
  return insuranceType === peruInsuranceSisConceptUuid || insuranceType === peruLegacySisPlanConceptUuid;
}

export function shouldPersistPeruInsuranceAttribute(
  attributeTypeUuid: string,
  attributes: Record<string, string> | undefined,
) {
  const insuranceType = attributes?.[peruInsuranceTypeAttributeTypeUuid];

  if (
    peruFinancerDependentAttributeTypeUuids.includes(attributeTypeUuid) &&
    (!insuranceType || insuranceType === peruInsuranceSelfFinancingConceptUuid)
  ) {
    return false;
  }

  if (peruSisOnlyAttributeTypeUuids.includes(attributeTypeUuid)) {
    return isPeruSisFinancer(insuranceType);
  }

  return true;
}

type SetInsuranceFormFieldValue = (field: string, value: string, shouldValidate?: boolean) => unknown;
type SetInsuranceFormFieldTouched = (field: string, isTouched: boolean, shouldValidate?: boolean) => unknown;

function writePeruInsuranceCoverageToForm(
  attributes: Record<string, string>,
  setFieldValue: SetInsuranceFormFieldValue,
  setFieldTouched?: SetInsuranceFormFieldTouched,
) {
  const insuranceType = attributes[peruInsuranceTypeAttributeTypeUuid] ?? '';

  peruFinancerDependentAttributeTypeUuids.forEach((attributeTypeUuid) => {
    setFieldValue(`attributes.${attributeTypeUuid}`, '', false);
  });
  setFieldValue(`attributes.${peruInsuranceTypeAttributeTypeUuid}`, insuranceType, false);

  const effectiveAttributes = { ...attributes };
  if (isPeruSisFinancer(insuranceType) && !effectiveAttributes[peruInsuranceAccreditationStatusAttributeTypeUuid]) {
    effectiveAttributes[peruInsuranceAccreditationStatusAttributeTypeUuid] =
      peruInsuranceAccreditationNotConsultedConceptUuid;
  }

  let writtenValues = insuranceType ? 1 : 0;
  if (insuranceType) {
    setFieldTouched?.(`attributes.${peruInsuranceTypeAttributeTypeUuid}`, true, false);
  }

  peruFinancerDependentAttributeTypeUuids.forEach((attributeTypeUuid) => {
    const value = effectiveAttributes[attributeTypeUuid];
    if (!value || !shouldPersistPeruInsuranceAttribute(attributeTypeUuid, effectiveAttributes)) {
      return;
    }

    setFieldValue(`attributes.${attributeTypeUuid}`, value, false);
    setFieldTouched?.(`attributes.${attributeTypeUuid}`, true, false);
    writtenValues += 1;
  });

  return writtenValues;
}

/**
 * Replaces coverage selected manually. Every real payer change invalidates the
 * previous payer's dependent values. Selecting SIS starts explicitly as "No
 * consultada" until a verification result replaces that default.
 */
export function replacePeruFinancerInForm(insuranceType: string, setFieldValue: SetInsuranceFormFieldValue) {
  writePeruInsuranceCoverageToForm({ [peruInsuranceTypeAttributeTypeUuid]: insuranceType }, setFieldValue);
}

/**
 * Atomically replaces coverage from an authoritative composite operation
 * (SETISIS/manual verification or copying a responsible person's coverage).
 * Clearing first and then writing the supplied snapshot preserves fresh values
 * even when their strings happen to equal those of the previous payer.
 */
export function replacePeruInsuranceCoverageInForm(
  attributes: Record<string, string>,
  setFieldValue: SetInsuranceFormFieldValue,
  setFieldTouched?: SetInsuranceFormFieldTouched,
) {
  if (!attributes[peruInsuranceTypeAttributeTypeUuid]) {
    return 0;
  }

  return writePeruInsuranceCoverageToForm(attributes, setFieldValue, setFieldTouched);
}

export const peruPhoneAttributeTypeUuid = '14d4f066-15f5-102d-96e4-000c29c2a5d7';
export const peruMobilePhoneAttributeTypeUuid = 'fee4e8ef-aef8-4bb9-8ed0-7ded6055c61f';
export const peruEmailAttributeTypeUuid = '4bdf3a33-2f63-11f0-8ab4-1a7535b1b3e8';
export const peruNationalityAttributeTypeUuid = '9b3df0a1-0c58-4f55-9868-9c38f1db1007';
export const peruNationalityConceptSetUuid = '7869ef7a-be6c-4108-9ee5-9cc7470e0b2d';
export const peruNationalityConceptUuid = 'e0370dea-d480-4721-a438-97a77d6c3349';

const peruDefaultPatientIdentifierTypeUuids = [
  peruDniPatientIdentifierTypeUuid, // DNI
];

export const peruSystemManagedPatientIdentifierTypeUuids = [
  peruSisIdnumregPatientIdentifierTypeUuid,
  peruSisContractPatientIdentifierTypeUuid,
  peruSisTemporaryPatientIdentifierTypeUuid,
  peruPrescriptionPatientIdentifierTypeUuid,
];

export const peruForeignPatientIdentifierTypeUuids = [
  peruCarnetExtranjeriaPatientIdentifierTypeUuid, // Carné de Extranjería
  peruPassportPatientIdentifierTypeUuid, // Pasaporte
  peruDiePatientIdentifierTypeUuid, // DIE; se presenta al usuario como Cédula de Identidad
];

const peruPreRegistrationSections = ['identityLookup'];
const peruSections = ['filiation', 'bloodData', 'insurance', 'responsiblePerson', 'medicalRecord'];
const peruResponsiblePersonSection = 'responsiblePerson';
const peruIdentityLookupFieldOrder = ['id', 'reniecLookup'];
const peruInsuranceFieldOrder = ['insuranceType', 'sisLookup', 'insuranceCode', 'insuranceAccreditationCheckedAt'];
const peruDemographicsFieldOrder = ['name', 'dob', 'gender', 'nationality'];
const peruContactFieldOrder = ['address', 'birthAddress', 'phone', 'mobilePhone', 'email'];
const peruLandlinePhoneValidationRegex = '^(?:[1-8][0-9]{7}|0[1-8][0-9]{7})$';
const peruMobilePhoneValidationRegex = '^(?:\\+51)?9[0-9]{8}$';
const peruEmailValidationRegex = '^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$';
const conceptUuidValidationRegex = '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$';
const peruPhonePlaceholder = '012345678';
const peruMobilePhonePlaceholder = '987654321';
// UUID/direction values must match the relationship types defined in
// sihsalus-content (configuration/backend_configuration/relationshiptypes).
// Keep these in sync when those UUIDs change.
const minorResponsibleRelationshipTypes = [
  'e6be4def-dbc8-462a-8714-53da66903cb8/aIsToB', // Madre
  '8d91a210-c2cc-11de-8d13-0010c6dffd0f/aIsToB', // Padre
  '057de23f-3d9c-4314-9391-4452970739c6/aIsToB', // Apoderado
];
const companionRelationshipType = '3501ac02-0fb0-4ced-8a3e-f578f0ff5276/aIsToB'; // Acompañante

const peruSectionDefinitions: Array<SectionDefinition> = [
  {
    id: 'identityLookup',
    name: 'Validación de identidad',
    fields: peruIdentityLookupFieldOrder,
  },
  {
    id: 'contact',
    name: 'Residencia, nacimiento y contacto',
    fields: ['address', 'birthAddress', 'phone', 'mobilePhone', 'email'],
  },
  {
    id: 'filiation',
    name: 'Datos de filiación',
    fields: ['civilStatus', 'ethnicity', 'nativeLanguage', 'occupation', 'educationLevel', 'religion'],
  },
  {
    id: 'bloodData',
    name: 'Grupo sanguíneo y factor Rh',
    fields: ['bloodGroup', 'rhFactor'],
  },
  {
    id: 'insurance',
    name: 'Financiador',
    fields: peruInsuranceFieldOrder,
  },
  {
    id: 'responsiblePerson',
    name: 'Vínculos y responsable',
    fields: [],
  },
  {
    id: 'medicalRecord',
    name: 'Historia clínica',
    fields: ['medicalRecordStatus', 'medicalRecordArchiveType'],
  },
];

const peruFieldDefinitions: Array<FieldDefinition> = [
  {
    id: 'mobilePhone',
    type: 'person attribute',
    uuid: peruMobilePhoneAttributeTypeUuid,
    label: 'Celular',
    placeholder: peruMobilePhonePlaceholder,
    showHeading: false,
    validation: { required: false, matches: peruMobilePhoneValidationRegex },
  },
  {
    id: 'email',
    type: 'person attribute',
    uuid: peruEmailAttributeTypeUuid,
    label: 'Correo electrónico',
    showHeading: false,
    validation: { required: false, matches: peruEmailValidationRegex },
  },
  {
    id: 'nationality',
    type: 'person attribute',
    uuid: peruNationalityAttributeTypeUuid,
    label: 'Nacionalidad',
    showHeading: false,
    answerConceptSetUuid: peruNationalityConceptSetUuid,
    searchable: true,
    validation: { required: false, matches: conceptUuidValidationRegex },
  },
  {
    id: 'civilStatus',
    type: 'person attribute',
    uuid: '8d871f2a-c2cc-11de-8d13-0010c6dffd0f',
    label: 'Estado civil',
    showHeading: false,
    answerConceptSetUuid: 'aa345a81-3811-4e9c-be18-d6be727623e0',
    customConceptAnswers: [
      { uuid: '798d5304-a301-4fb9-9a55-c568ab843c2d', label: 'Soltero(a)' },
      { uuid: 'c40e34a1-47b4-4627-945f-bea67f9017df', label: 'Casado(a)' },
      { uuid: 'bff95b64-d1b5-45ec-b5ad-a736c38a4cc1', label: 'Conviviente' },
      { uuid: 'a10b6eeb-287f-4580-8ba7-9c8ee78a6ffc', label: 'Divorciado(a)' },
      { uuid: 'b8e84a87-3dca-4c0b-a524-ef2b124166d4', label: 'Viudo(a)' },
      { uuid: '62bd5ec8-5ffb-4ddc-97b4-84fde7bab601', label: 'Otros' },
      { uuid: '3a88104a-3f04-4a43-8835-bc976b950527', label: 'No indicado' },
    ],
  },
  {
    id: 'ethnicity',
    type: 'person attribute',
    uuid: '8d871386-c2cc-11de-8d13-0010c6dffd0f',
    label: 'Etnia',
    showHeading: false,
    answerConceptSetUuid: '70482c1e-181e-416d-a0c4-a93919f9f2ef',
    answerConceptCodeSource: 'MINSA-ETNIAS',
    searchable: true,
  },
  {
    id: 'nativeLanguage',
    type: 'person attribute',
    uuid: '8d872150-c2cc-11de-8d13-0010c6dffd0f',
    label: 'Idioma nativo',
    showHeading: false,
    answerConceptSetUuid: '52f75b05-9a74-57b3-baeb-d2d300b62b09',
    searchable: true,
  },
  {
    id: 'occupation',
    type: 'person attribute',
    uuid: '8d871afc-c2cc-11de-8d13-0010c6dffd0f',
    label: 'Ocupación',
    showHeading: false,
    answerConceptSetUuid: 'd1c52a69-46b2-5c1e-ab88-5d5e6d2c8b49',
    searchable: true,
  },
  {
    id: 'educationLevel',
    type: 'person attribute',
    uuid: '8d87236c-c2cc-11de-8d13-0010c6dffd0f',
    label: 'Grado de instrucción',
    showHeading: false,
    answerConceptSetUuid: '2d790984-f088-4d68-984d-efab9db8c889',
  },
  {
    id: 'religion',
    type: 'person attribute',
    uuid: '77bbb234-2312-4644-99d0-fa894d438817',
    label: 'Religión',
    showHeading: false,
    answerConceptSetUuid: '6de6d87e-5af8-41d9-98d2-b660fabf25d9',
  },
  {
    id: 'insuranceType',
    type: 'person attribute',
    uuid: peruInsuranceTypeAttributeTypeUuid,
    label: 'Financiador',
    showHeading: false,
    answerConceptSetUuid: '6b932638-242e-49ef-8ba7-0ae87199835c',
    validation: { required: true },
  },
  {
    id: 'insuranceCode',
    type: 'person attribute',
    uuid: peruInsuranceCodeAttributeTypeUuid,
    label: 'Código de seguro o afiliación',
    showHeading: false,
  },
  {
    id: 'bloodGroup',
    type: 'person attribute',
    uuid: '9b3df0a1-0c58-4f55-9868-9c38f1db1001',
    codedInputType: 'radio',
    label: 'Grupo sanguíneo',
    showHeading: false,
    answerConceptSetUuid: '9b3df0a1-0c58-4f55-9868-9c38f1db2001',
    customConceptAnswers: [
      { uuid: '8afda27f-8a57-4e45-94dd-297c62a0e1dc', label: 'A' },
      { uuid: 'ac4abc9d-aea9-4676-ba93-125ffd682c41', label: 'B' },
      { uuid: 'ba95eb27-f23e-4587-8a3d-8437e953d374', label: 'AB' },
      { uuid: 'fe9c1d29-077d-4923-acc9-f49798b86b76', label: 'O' },
    ],
  },
  {
    id: 'rhFactor',
    type: 'person attribute',
    uuid: '9b3df0a1-0c58-4f55-9868-9c38f1db1002',
    codedInputType: 'radio',
    label: 'Factor Rh',
    showHeading: false,
    answerConceptSetUuid: '54b52ca9-8168-4f63-b2a3-a18899bf0baa',
    customConceptAnswers: [
      { uuid: '9b3df0a1-0c58-4f55-9868-9c38f1db2021', label: 'Rh positivo' },
      { uuid: '9b3df0a1-0c58-4f55-9868-9c38f1db2022', label: 'Rh negativo' },
    ],
  },
  {
    id: 'medicalRecordStatus',
    type: 'person attribute',
    uuid: '9b3df0a1-0c58-4f55-9868-9c38f1db1003',
    label: 'Estado de historia clínica',
    showHeading: false,
    answerConceptSetUuid: '9b3df0a1-0c58-4f55-9868-9c38f1db2003',
    customConceptAnswers: [
      { uuid: '9b3df0a1-0c58-4f55-9868-9c38f1db2031', label: 'Activa' },
      { uuid: '9b3df0a1-0c58-4f55-9868-9c38f1db2032', label: 'Pasiva' },
      { uuid: '9b3df0a1-0c58-4f55-9868-9c38f1db2033', label: 'Eliminada' },
    ],
    defaultValue: '9b3df0a1-0c58-4f55-9868-9c38f1db2031',
    readOnlyOnCreate: true,
  },
  {
    id: 'medicalRecordArchiveType',
    type: 'person attribute',
    uuid: '9b3df0a1-0c58-4f55-9868-9c38f1db1004',
    label: 'Tipo de archivo de historia clínica',
    showHeading: false,
    answerConceptSetUuid: '9b3df0a1-0c58-4f55-9868-9c38f1db2004',
    customConceptAnswers: [
      { uuid: '9b3df0a1-0c58-4f55-9868-9c38f1db2041', label: 'Archivo común' },
      { uuid: '9b3df0a1-0c58-4f55-9868-9c38f1db2042', label: 'Archivo especial' },
    ],
    defaultValue: '9b3df0a1-0c58-4f55-9868-9c38f1db2041',
    readOnlyOnCreate: true,
  },
  {
    id: 'insuranceAccreditationStatus',
    type: 'person attribute',
    uuid: peruInsuranceAccreditationStatusAttributeTypeUuid,
    label: 'Estado de acreditación del financiador',
    showHeading: false,
    answerConceptSetUuid: '9b3df0a1-0c58-4f55-9868-9c38f1db2005',
    customConceptAnswers: [
      { uuid: peruInsuranceAccreditationActiveConceptUuid, label: 'Vigente' },
      { uuid: peruInsuranceAccreditationInactiveConceptUuid, label: 'No vigente' },
      { uuid: peruInsuranceAccreditationPendingConceptUuid, label: 'Pendiente' },
      { uuid: peruInsuranceAccreditationNotConsultedConceptUuid, label: 'No consultada' },
    ],
    defaultValue: peruInsuranceAccreditationNotConsultedConceptUuid,
  },
  {
    id: 'insuranceAccreditationCheckedAt',
    type: 'person attribute',
    uuid: peruInsuranceAccreditationCheckedAtAttributeTypeUuid,
    label: 'Fecha de acreditación',
    inputType: 'date',
    allowFutureDates: false,
    showHeading: false,
  },
];

function appendMissingById<T extends { id: string }>(configured: Array<T>, defaults: Array<T>) {
  const configuredIds = new Set(configured.map((item) => item.id));
  return [...configured, ...defaults.filter((item) => !configuredIds.has(item.id))];
}

function requirePeruFinancing(fields: Array<FieldDefinition>): Array<FieldDefinition> {
  return fields.map((field) =>
    field.id === 'insuranceType'
      ? {
          ...field,
          validation: { ...field.validation, required: true },
        }
      : field,
  );
}

function mergeSectionDefinitions(configured: Array<SectionDefinition>, defaults: Array<SectionDefinition>) {
  const defaultsById = new Map(defaults.map((section) => [section.id, section]));

  return appendMissingById(
    configured.map((section) => {
      const defaultSection = defaultsById.get(section.id);
      if (!defaultSection) {
        return section;
      }

      return {
        ...defaultSection,
        ...section,
        fields: [...section.fields, ...defaultSection.fields.filter((field) => !section.fields.includes(field))],
      };
    }),
    defaults,
  );
}

function orderPeruDemographicsSection(sectionDefinitions: Array<SectionDefinition>) {
  const demographics = sectionDefinitions.find((section) => section.id === 'demographics');
  if (!demographics) {
    return [
      ...sectionDefinitions,
      {
        id: 'demographics',
        name: 'Basic Info',
        fields: peruDemographicsFieldOrder,
      },
    ];
  }

  return sectionDefinitions.map((section) =>
    section.id === 'demographics'
      ? {
          ...section,
          fields: orderPeruDemographicsFields(section.fields),
        }
      : section,
  );
}

function orderPeruDemographicsFields(fields: Array<string>) {
  const visibleDemographicsFields = [
    ...fields.filter(
      (field) =>
        !peruIdentityLookupFieldOrder.includes(field) &&
        field !== 'minsaLookup' &&
        field !== 'birthplace' &&
        field !== 'birthAddress',
    ),
    'nationality',
  ].filter((field, index, demographicsFields) => demographicsFields.indexOf(field) === index);

  return [
    ...peruDemographicsFieldOrder.filter((field) => visibleDemographicsFields.includes(field)),
    ...visibleDemographicsFields.filter((field) => !peruDemographicsFieldOrder.includes(field)),
  ];
}

function normalizePeruLookupSection(sectionDefinitions: Array<SectionDefinition>) {
  const identityLookupFields = new Set([...peruIdentityLookupFieldOrder, 'minsaLookup']);
  const relocatedFields = new Set([...identityLookupFields, 'sisLookup']);

  return sectionDefinitions.map((section) => {
    if (section.id === 'identityLookup') {
      const fields = [
        ...peruIdentityLookupFieldOrder.filter((field) => section.fields.includes(field)),
        ...section.fields
          .map((field) => (field === 'minsaLookup' ? 'reniecLookup' : field))
          .filter((field) => field !== 'sisLookup' && !peruIdentityLookupFieldOrder.includes(field)),
      ].filter((field, index, fields) => fields.indexOf(field) === index);

      return {
        ...section,
        fields,
      };
    }

    if (section.id === 'insurance') {
      const fields = ['sisLookup', ...section.fields.filter((field) => !identityLookupFields.has(field))].filter(
        (field, index, insuranceFields) => insuranceFields.indexOf(field) === index,
      );

      return {
        ...section,
        fields: [
          ...peruInsuranceFieldOrder.filter((field) => fields.includes(field)),
          ...fields.filter((field) => !peruInsuranceFieldOrder.includes(field)),
        ],
      };
    }

    return {
      ...section,
      fields: section.fields.filter((field) => !relocatedFields.has(field)),
    };
  });
}

function orderPeruContactSection(sectionDefinitions: Array<SectionDefinition>) {
  return sectionDefinitions.map((section) => {
    if (section.id !== 'contact') {
      return section;
    }

    const fields = section.fields.filter((field) => field !== 'birthplace');

    return {
      ...section,
      fields: [
        ...peruContactFieldOrder.filter((field) => fields.includes(field)),
        ...fields.filter((field) => !peruContactFieldOrder.includes(field)),
      ].filter((field, index, fields) => fields.indexOf(field) === index),
    };
  });
}

function placeResponsiblePersonAfterDemographics(sections: Array<string>) {
  const responsiblePersonIndex = sections.indexOf(peruResponsiblePersonSection);

  if (responsiblePersonIndex === -1) {
    return sections;
  }

  sections.splice(responsiblePersonIndex, 1);
  const demographicsIndex = sections.indexOf('demographics');
  const insertionIndex = demographicsIndex === -1 ? sections.length : demographicsIndex + 1;
  sections.splice(insertionIndex, 0, peruResponsiblePersonSection);

  return sections;
}

export function getEffectiveRegistrationConfig(config: RegistrationConfig): RegistrationConfig {
  const sections = config.sections.filter(
    (section) =>
      section !== 'relationships' && section !== 'birthplace' && !peruPreRegistrationSections.includes(section),
  );
  const phoneFieldConfiguration = (config.fieldConfigurations.phone ?? {}) as Partial<
    RegistrationConfig['fieldConfigurations']['phone']
  >;

  peruPreRegistrationSections
    .slice()
    .reverse()
    .forEach((section) => {
      if (!sections.includes(section)) {
        sections.unshift(section);
      }
    });

  let insertionIndex = sections.length;

  peruSections.forEach((section) => {
    if (sections.includes(section)) {
      return;
    }

    sections.splice(insertionIndex, 0, section);
    insertionIndex += 1;
  });

  placeResponsiblePersonAfterDemographics(sections);

  const defaultPatientIdentifierTypes = [
    ...config.defaultPatientIdentifierTypes,
    ...peruDefaultPatientIdentifierTypeUuids.filter((uuid) => !config.defaultPatientIdentifierTypes.includes(uuid)),
  ];
  const hiddenPatientIdentifierTypeUuids = [
    ...config.hiddenPatientIdentifierTypeUuids,
    ...peruSystemManagedPatientIdentifierTypeUuids.filter(
      (uuid) => !config.hiddenPatientIdentifierTypeUuids.includes(uuid),
    ),
  ];

  return {
    ...config,
    sections,
    sectionDefinitions: orderPeruContactSection(
      orderPeruDemographicsSection(
        normalizePeruLookupSection(mergeSectionDefinitions(config.sectionDefinitions, peruSectionDefinitions)),
      ),
    ),
    fieldDefinitions: requirePeruFinancing(appendMissingById(config.fieldDefinitions, peruFieldDefinitions)),
    fieldConfigurations: {
      ...config.fieldConfigurations,
      name: {
        ...config.fieldConfigurations.name,
        requireFamilyName2: true,
      },
      phone: {
        ...phoneFieldConfiguration,
        personAttributeUuid: phoneFieldConfiguration.personAttributeUuid || peruPhoneAttributeTypeUuid,
        placeholder: phoneFieldConfiguration.placeholder || peruPhonePlaceholder,
        validation: {
          required: phoneFieldConfiguration.validation?.required ?? false,
          matches: phoneFieldConfiguration.validation?.matches || peruLandlinePhoneValidationRegex,
        },
      },
    },
    relationshipOptions: {
      ...config.relationshipOptions,
      minorResponsibleRelationshipTypes,
      companionRelationshipType,
    },
    defaultPatientIdentifierTypes,
    hiddenPatientIdentifierTypeUuids,
  };
}
