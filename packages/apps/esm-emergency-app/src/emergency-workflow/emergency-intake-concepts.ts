/**
 * Answers and relationship types that sihsalus-content defines for an emergency intake. Its patient
 * flags ("Paciente incapaz de comunicarse", "Requiere responsable") and the REST API only understand
 * these UUIDs: a plain code such as `unconscious` is stored, but it comes back empty.
 */

const motherRelationshipTypeUuid = 'e6be4def-dbc8-462a-8714-53da66903cb8';
const fatherRelationshipTypeUuid = '8d91a210-c2cc-11de-8d13-0010c6dffd0f';
const guardianRelationshipTypeUuid = '057de23f-3d9c-4314-9391-4452970739c6';
const companionRelationshipTypeUuid = '3501ac02-0fb0-4ced-8a3e-f578f0ff5276';

const otherConceptUuid = '4cf9f13f-bbac-50db-8fac-85205b58b44c';
const parentConceptUuid = '65aa5c3c-8f5c-48d9-b5fb-b2f2b360a887';

/** Set "Condición de Comunicación al Ingreso". */
export const communicationConditions = [
  { value: 'communicates', label: 'Puede comunicarse', conceptUuid: '1ec93f2a-2dfb-4ab5-9941-5172d4cc4c2c' },
  { value: 'unconscious', label: 'Inconsciente', conceptUuid: '4e494787-86c2-4de6-8c4d-06431f2c4150' },
  { value: 'comatose', label: 'Comatoso', conceptUuid: 'a2795025-e76b-402c-9b14-3ac358f7be44' },
  { value: 'disoriented', label: 'Desorientado', conceptUuid: '67f75970-ee4b-4e22-8e82-d4cc5e82bb2c' },
  { value: 'non_verbal', label: 'No verbal', conceptUuid: '1cc85da7-fbb0-4f34-8ebd-06106ad971cd' },
  { value: 'language_barrier', label: 'Barrera de idioma', conceptUuid: '52d9ea84-7ea6-44a4-b3e2-a89038783286' },
  { value: 'minor_without_data', label: 'Menor sin datos', conceptUuid: '1e4bb9e1-27bd-4c7f-af6a-fc9d6f45e7d2' },
  { value: 'other', label: 'Otro', conceptUuid: otherConceptUuid },
] as const;

export interface ResponsibleType {
  value: string;
  label: string;
  conceptUuid: string;
  /** Sex of the responsible person when the type already tells it. */
  gender?: 'F' | 'M';
  /** How the responsible person is linked to the patient. Without it there is nobody to register. */
  relationshipTypeUuid?: string;
}

/** Set "Tipo de Informante o Responsable al Ingreso". */
export const responsibleTypes: ReadonlyArray<ResponsibleType> = [
  {
    value: 'mother',
    label: 'Madre',
    conceptUuid: parentConceptUuid,
    gender: 'F',
    relationshipTypeUuid: motherRelationshipTypeUuid,
  },
  {
    value: 'father',
    label: 'Padre',
    conceptUuid: parentConceptUuid,
    gender: 'M',
    relationshipTypeUuid: fatherRelationshipTypeUuid,
  },
  {
    value: 'guardian',
    label: 'Apoderado o tutor legal',
    conceptUuid: '385b55ce-070c-4c8c-b018-4813f5796881',
    relationshipTypeUuid: guardianRelationshipTypeUuid,
  },
  {
    value: 'family',
    label: 'Otro familiar',
    conceptUuid: 'ceaaec9f-b581-4a66-af7d-17d1c69da2a0',
    relationshipTypeUuid: companionRelationshipTypeUuid,
  },
  {
    value: 'companion',
    label: 'Acompañante',
    conceptUuid: '4c8f2164-1554-4514-aaf2-0f6472b1fbe7',
    relationshipTypeUuid: companionRelationshipTypeUuid,
  },
  {
    value: 'neighbor',
    label: 'Vecino',
    conceptUuid: 'ee6b3d5a-79f0-41f1-a812-0f72ea7227a0',
    relationshipTypeUuid: companionRelationshipTypeUuid,
  },
  {
    value: 'police',
    label: 'Policía Nacional (PNP)',
    conceptUuid: '4e8ee8f5-9576-4fde-b399-501a161fa75d',
    relationshipTypeUuid: companionRelationshipTypeUuid,
  },
  {
    value: 'paramedic',
    label: 'SAMU o ambulancia',
    conceptUuid: '49b9110d-bc5e-4724-8c70-993b4b623ce7',
    relationshipTypeUuid: companionRelationshipTypeUuid,
  },
  {
    value: 'emergency_staff',
    label: 'Personal de salud',
    conceptUuid: 'c565ec6d-3a4f-4f75-a157-bfd9d2ed2c29',
    relationshipTypeUuid: companionRelationshipTypeUuid,
  },
  {
    value: 'prosecutor',
    label: 'Fiscalía',
    conceptUuid: '1c9a18bb-b248-4748-9fd9-0586a19df463',
    relationshipTypeUuid: companionRelationshipTypeUuid,
  },
  {
    value: 'institution',
    label: 'Institución',
    conceptUuid: '74a58294-3f17-40b2-8427-fab6165eec98',
    relationshipTypeUuid: companionRelationshipTypeUuid,
  },
  {
    value: 'other',
    label: 'Otro',
    conceptUuid: otherConceptUuid,
    relationshipTypeUuid: companionRelationshipTypeUuid,
  },
  { value: 'none', label: 'Llegó sin acompañante', conceptUuid: '27d24fe8-dffe-41aa-840c-e8ab9fd8e116' },
];

export function getCommunicationConditionConceptUuid(value?: string) {
  return communicationConditions.find((condition) => condition.value === value)?.conceptUuid;
}

export function getResponsibleType(value?: string) {
  return responsibleTypes.find((type) => type.value === value);
}
