import {
  admissionIdentificationStatusAttributeTypeUuid,
  admissionIdentificationStatusConceptUuids,
  admissionInformantAttributeTypeUuid,
  documentTypeConceptUuids,
  getDocumentTypeDefinitionByIdentifierType,
  identityVerificationStatusConceptUuids,
  personDocumentTypeAttributeTypeUuid,
  personIdentityVerificationSourceAttributeTypeUuid,
  personIdentityVerificationStatusAttributeTypeUuid,
  personIdentityVerifiedAtAttributeTypeUuid,
} from '../../identity/identity-documents';
import type {
  FormValues,
  IdentifierSource,
  PatientIdentifierType,
  PatientIdentifierValue,
} from '../../patient-registration.types';
import { getPeruIdentifierRule } from '../../peru-identifier-validation';
import {
  peruCarnetExtranjeriaPatientIdentifierTypeUuid,
  peruCnvPatientIdentifierTypeUuid,
  peruDiePatientIdentifierTypeUuid,
  peruDniPatientIdentifierTypeUuid,
  peruForeignPatientIdentifierTypeUuids,
  peruOtherPatientIdentifierTypeUuid,
  peruPassportPatientIdentifierTypeUuid,
  peruTemporaryAffiliationPatientIdentifierTypeUuid,
} from '../../peru-registration-config';

const exclusiveIdentifierTypeUuids: Record<string, Array<string>> = {
  [peruDniPatientIdentifierTypeUuid]: [
    ...peruForeignPatientIdentifierTypeUuids,
    peruTemporaryAffiliationPatientIdentifierTypeUuid,
  ],
  ...Object.fromEntries(
    peruForeignPatientIdentifierTypeUuids.map((uuid) => [uuid, [peruDniPatientIdentifierTypeUuid]]),
  ),
  [peruTemporaryAffiliationPatientIdentifierTypeUuid]: [peruDniPatientIdentifierTypeUuid],
};

/** Identity documents in the order admission staff see them most often. */
const selectableDocumentTypeUuids: ReadonlyArray<string> = [
  peruDniPatientIdentifierTypeUuid,
  peruCnvPatientIdentifierTypeUuid,
  peruCarnetExtranjeriaPatientIdentifierTypeUuid,
  peruPassportPatientIdentifierTypeUuid,
  peruDiePatientIdentifierTypeUuid,
  peruTemporaryAffiliationPatientIdentifierTypeUuid,
  peruOtherPatientIdentifierTypeUuid,
];

export function normalizeSearchValue(value?: string) {
  return (value ?? '')
    .trim()
    .toLocaleLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '');
}

export function isEmergencyIdentifierContext(
  sessionLocation?: { display?: string; name?: string; uuid?: string } | null,
  search = globalThis.location?.search ?? '',
) {
  const locationLabel = normalizeSearchValue(sessionLocation?.display ?? sessionLocation?.name);
  const source = normalizeSearchValue(new URLSearchParams(search).get('source') ?? '');

  return (
    sessionLocation?.uuid === '35d2234e-129a-4c40-abb2-1ae0b2400003' ||
    locationLabel.includes('emergencia') ||
    locationLabel.includes('emergency') ||
    source === 'emergency' ||
    source === 'emergencia'
  );
}

export function setIdentifierSource(
  identifierSource: IdentifierSource,
  identifierValue: string,
  initialValue: string,
): {
  identifierValue: string;
  autoGeneration: boolean;
  selectedSource: IdentifierSource;
} {
  const autoGeneration = identifierSource?.autoGenerationOption?.automaticGenerationEnabled;
  const manualEntryEnabled = identifierSource?.autoGenerationOption?.manualEntryEnabled;
  return {
    selectedSource: identifierSource,
    autoGeneration,
    identifierValue:
      autoGeneration && !manualEntryEnabled
        ? 'auto-generated'
        : identifierValue !== 'auto-generated'
          ? identifierValue
          : initialValue,
  };
}

export function initializeIdentifier(identifierType: PatientIdentifierType, identifierProps): PatientIdentifierValue {
  return {
    identifierTypeUuid: identifierType.uuid,
    identifierName: identifierType.name,
    preferred: identifierType.isPrimary,
    initialValue: '',
    required: identifierType.isPrimary || identifierType.required,
    ...identifierProps,
    ...setIdentifierSource(
      identifierProps?.selectedSource ?? identifierType.identifierSources?.[0],
      identifierProps?.identifierValue,
      identifierProps?.initialValue ?? '',
    ),
  };
}

/**
 * Whether the server offers the Peruvian documents, whose status person attributes come from sihsalus-content.
 * Only the DNI tells: DIE and CNV reuse the UUIDs of two identifier types that every OpenMRS server has.
 */
export function usesPeruIdentityDocuments(identifierTypes: Array<PatientIdentifierType> = []) {
  return identifierTypes.some((type) => type.uuid === peruDniPatientIdentifierTypeUuid);
}

export function isIdentityDocumentIdentifier(
  identifiers: FormValues['identifiers'],
  identifierFieldName: string,
  identifierTypes: Array<PatientIdentifierType> = [],
) {
  const identifier = identifiers?.[identifierFieldName];
  const identifierType = identifierTypes.find(
    (type) => type.fieldName === identifierFieldName || type.uuid === identifier?.identifierTypeUuid,
  );

  const hasDocumentDefinitions = identifierTypes.some((type) => !!getDocumentTypeDefinitionByIdentifierType(type.uuid));

  if (identifierType && hasDocumentDefinitions) {
    return (
      identifierType.uuid === peruOtherPatientIdentifierTypeUuid ||
      identifierType.uuid === peruTemporaryAffiliationPatientIdentifierTypeUuid ||
      !!getDocumentTypeDefinitionByIdentifierType(identifierType.uuid)
    );
  }

  return identifierType ? !identifierType.isPrimary && !identifierType.required : !identifier?.required;
}

export function getIdentityDocumentFieldNames(
  identifiers: FormValues['identifiers'],
  identifierTypes: Array<PatientIdentifierType> = [],
) {
  return Object.keys(identifiers ?? {}).filter((fieldName) =>
    isIdentityDocumentIdentifier(identifiers, fieldName, identifierTypes),
  );
}

export function countIdentityDocumentIdentifiers(
  identifiers: FormValues['identifiers'],
  identifierTypes: Array<PatientIdentifierType> = [],
) {
  return getIdentityDocumentFieldNames(identifiers, identifierTypes).length;
}

export function deleteIdentifierType(
  identifiers: FormValues['identifiers'],
  identifierFieldName,
  identifierTypes: Array<PatientIdentifierType> = [],
) {
  if (
    isIdentityDocumentIdentifier(identifiers, identifierFieldName, identifierTypes) &&
    countIdentityDocumentIdentifiers(identifiers, identifierTypes) <= 1
  ) {
    return identifiers;
  }

  return Object.fromEntries(Object.entries(identifiers).filter(([fieldName]) => fieldName !== identifierFieldName));
}

/** Drops the documents a person cannot hold together with `identifierTypeUuid` (DNI and a foreign document). */
export function removeExclusiveIdentifiers(identifiers: FormValues['identifiers'], identifierTypeUuid: string) {
  const excludedTypeUuids = exclusiveIdentifierTypeUuids[identifierTypeUuid] ?? [];

  return Object.fromEntries(
    Object.entries(identifiers ?? {}).filter(
      ([, identifier]) => !excludedTypeUuids.includes(identifier.identifierTypeUuid),
    ),
  );
}

export function getSelectableDocumentTypes(
  identifierTypes: Array<PatientIdentifierType> = [],
  { hiddenTypeUuids = [], allowOther = false }: { hiddenTypeUuids?: ReadonlyArray<string>; allowOther?: boolean } = {},
) {
  return selectableDocumentTypeUuids
    .filter((uuid) => !hiddenTypeUuids.includes(uuid) && (allowOther || uuid !== peruOtherPatientIdentifierTypeUuid))
    .map((uuid) => identifierTypes.find((identifierType) => identifierType.uuid === uuid))
    .filter((identifierType): identifierType is PatientIdentifierType => !!identifierType);
}

/**
 * Replaces the main identity document. The typed number survives only when it is also
 * written the same way in the new document, so choosing the wrong type first costs nothing
 * and a DNI is never turned into a different, apparently valid number.
 */
export function replaceMainIdentityDocument(
  identifiers: FormValues['identifiers'],
  nextType: PatientIdentifierType,
  identifierTypes: Array<PatientIdentifierType> = [],
): FormValues['identifiers'] {
  const [mainFieldName] = getIdentityDocumentFieldNames(identifiers, identifierTypes);
  const typedValue = identifiers?.[mainFieldName]?.identifierValue ?? '';
  const rule = getPeruIdentifierRule(nextType);
  const keepsTypedValue = !rule || rule.sanitize(typedValue) === typedValue;
  const otherIdentifiers = Object.fromEntries(
    Object.entries(removeExclusiveIdentifiers(identifiers, nextType.uuid)).filter(
      ([fieldName]) => fieldName !== mainFieldName && fieldName !== nextType.fieldName,
    ),
  );

  return {
    [nextType.fieldName]:
      identifiers?.[nextType.fieldName] ??
      initializeIdentifier(nextType, { identifierValue: keepsTypedValue ? typedValue : '' }),
    ...otherIdentifiers,
  };
}

export function removeIdentityDocuments(
  identifiers: FormValues['identifiers'],
  identifierTypes: Array<PatientIdentifierType> = [],
): FormValues['identifiers'] {
  const documentFieldNames = getIdentityDocumentFieldNames(identifiers, identifierTypes);

  return Object.fromEntries(
    Object.entries(identifiers ?? {}).filter(([fieldName]) => !documentFieldNames.includes(fieldName)),
  );
}

export function isUndocumentedPatient(attributes: FormValues['attributes']) {
  return attributes?.[personDocumentTypeAttributeTypeUuid] === documentTypeConceptUuids.undocumented;
}

/**
 * Person attributes that must follow the identity documents of the form. A patient without a
 * document is registered with the medical record number only (NTS 139-MINSA, 4.2.23), and stays
 * flagged as pending until the document or the name is known.
 */
export function getIdentityStatusAttributes({
  attributes,
  initialAttributes,
  hasIdentityDocument,
  isUnidentified,
}: {
  attributes: FormValues['attributes'];
  initialAttributes?: FormValues['attributes'];
  hasIdentityDocument: boolean;
  isUnidentified: boolean;
}): Record<string, string> {
  const changes: Record<string, string> = {};
  const { pending, partial, confirmed } = admissionIdentificationStatusConceptUuids;
  const isUnresolved = (status?: string) => status === pending || status === partial;

  if (hasIdentityDocument) {
    if (isUndocumentedPatient(attributes)) {
      changes[personDocumentTypeAttributeTypeUuid] = '';
    }
    if (
      attributes?.[personIdentityVerificationStatusAttributeTypeUuid] ===
      identityVerificationStatusConceptUuids.undocumented
    ) {
      changes[personIdentityVerificationStatusAttributeTypeUuid] = '';
    }
  } else {
    changes[personDocumentTypeAttributeTypeUuid] = documentTypeConceptUuids.undocumented;
    changes[personIdentityVerificationStatusAttributeTypeUuid] = identityVerificationStatusConceptUuids.undocumented;
    [personIdentityVerificationSourceAttributeTypeUuid, personIdentityVerifiedAtAttributeTypeUuid]
      .filter((attributeTypeUuid) => attributes?.[attributeTypeUuid])
      .forEach((attributeTypeUuid) => {
        changes[attributeTypeUuid] = '';
      });
  }

  if (isUnidentified) {
    changes[admissionIdentificationStatusAttributeTypeUuid] = pending;
  } else if (!hasIdentityDocument) {
    changes[admissionIdentificationStatusAttributeTypeUuid] = partial;
  } else if (isUnresolved(attributes?.[admissionIdentificationStatusAttributeTypeUuid])) {
    changes[admissionIdentificationStatusAttributeTypeUuid] = isUnresolved(
      initialAttributes?.[admissionIdentificationStatusAttributeTypeUuid],
    )
      ? confirmed
      : '';
  }

  // The form only asks who brought the patient while the name is unknown: do not save an answer nobody can see.
  const savedInformant = initialAttributes?.[admissionInformantAttributeTypeUuid] ?? '';
  if (!isUnidentified && (attributes?.[admissionInformantAttributeTypeUuid] ?? '') !== savedInformant) {
    changes[admissionInformantAttributeTypeUuid] = savedInformant;
  }

  return changes;
}
