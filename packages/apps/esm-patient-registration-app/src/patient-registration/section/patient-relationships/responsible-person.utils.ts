import {
  calculatePatientAge,
  estimatePatientBirthdateFromAge,
  formatCalendarDate,
  formatPersonName,
  getLocalCalendarDate,
  MAX_PATIENT_AGE_YEARS,
  parsePatientBirthdate,
  validatePatientBirthdate,
  validatePlainNumberInput,
} from '@openmrs/esm-utils';
import {
  documentTypeConceptUuids,
  getDocumentTypeDefinitionByConcept,
  isValidDocumentNumber,
  normalizeDocumentNumber,
  personDocumentNumberAttributeTypeUuid,
  personDocumentTypeAttributeTypeUuid,
} from '../../identity/identity-documents';
import { patientFamilyNameMaxLength, patientGivenNameMaxLength, patientNamePattern } from '../../patient-name-limits';
import type { NewResponsiblePersonValues, RelationshipValue } from '../../patient-registration.types';
import { getPeruIdentifierRule } from '../../peru-identifier-validation';

const peruLandlinePhoneRegex = /^(?:[1-8][0-9]{7}|0[1-8][0-9]{7})$/;
const peruMobilePhoneRegex = /^(?:\+51)?9[0-9]{8}$/;

export type ResponsiblePersonFormValues = NewResponsiblePersonValues;

export type ResponsiblePersonValidationErrors = Partial<Record<keyof ResponsiblePersonFormValues, string>>;

export interface ResponsiblePersonValidationOptions {
  /** Youngest age accepted for this person. Without it any age is valid. */
  minimumAge?: number;
  requireDocument?: boolean;
  /** The number is also the one of the patient, which happens when their documents are mixed up. */
  usesPatientDocument?: boolean;
}

const genderToOpenmrsCode: Record<string, string> = {
  male: 'M',
  female: 'F',
  other: 'O',
  unknown: 'U',
};

function isValidPersonName(value: string) {
  return patientNamePattern.test(value.trim());
}

function validateRequiredName(value: string, requiredMessage: string): string | undefined {
  const trimmedValue = value.trim();

  if (!trimmedValue) {
    return requiredMessage;
  }

  if (trimmedValue.length < 2) {
    return 'nameTooShort';
  }

  if (!isValidPersonName(trimmedValue)) {
    return 'nameContainsInvalidCharacters';
  }

  return undefined;
}

function validateOptionalName(value: string, maxLength: number, maxLengthMessage: string): string | undefined {
  const trimmedValue = value.trim();

  if (!trimmedValue) {
    return undefined;
  }

  if (trimmedValue.length > maxLength) {
    return maxLengthMessage;
  }

  if (!isValidPersonName(trimmedValue)) {
    return 'nameContainsInvalidCharacters';
  }

  return undefined;
}

/** Rule to write a document number, the same one the documents of the patient follow. */
export function getResponsibleDocumentRule(documentTypeConceptUuid?: string) {
  const uuid = getDocumentTypeDefinitionByConcept(documentTypeConceptUuid)?.patientIdentifierTypeUuid;
  return uuid ? getPeruIdentifierRule({ uuid, name: '' }) : undefined;
}

export function getResponsibleDocumentNumber({
  documentNumber = '',
  documentTypeConceptUuid,
}: Pick<ResponsiblePersonFormValues, 'documentNumber' | 'documentTypeConceptUuid'>) {
  return documentTypeConceptUuid === documentTypeConceptUuids.undocumented
    ? ''
    : normalizeDocumentNumber(documentNumber, getDocumentTypeDefinitionByConcept(documentTypeConceptUuid));
}

function validateDocument(
  values: ResponsiblePersonFormValues,
  { requireDocument, usesPatientDocument }: ResponsiblePersonValidationOptions,
): string | undefined {
  const { documentTypeConceptUuid } = values;
  const documentNumber = getResponsibleDocumentNumber(values);

  if (!documentNumber) {
    return requireDocument && documentTypeConceptUuid !== documentTypeConceptUuids.undocumented
      ? 'responsibleDocumentRequired'
      : undefined;
  }

  if (usesPatientDocument) {
    return 'responsibleDocumentIsFromPatient';
  }

  return isValidDocumentNumber(documentNumber, getDocumentTypeDefinitionByConcept(documentTypeConceptUuid))
    ? undefined
    : (getResponsibleDocumentRule(documentTypeConceptUuid)?.messageKey ?? 'identityLookupInvalidDocument');
}

function getMinimumAgeMessage(minimumAge: number) {
  return minimumAge < 18 ? 'responsibleParentAgeTooLow' : 'responsiblePersonMustBeAdult';
}

function getBirthdateParts(value?: Date | string) {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : getLocalCalendarDate(value);
  }

  return typeof value === 'string' ? parsePatientBirthdate(value) : null;
}

export function validateResponsiblePersonForm(
  values: ResponsiblePersonFormValues,
  options: ResponsiblePersonValidationOptions = {},
): ResponsiblePersonValidationErrors {
  const errors: ResponsiblePersonValidationErrors = {};
  const estimatedAge = values.estimatedAge.trim();
  const usesEstimatedBirthdate = values.birthdateEstimated ?? !values.birthdate;

  const givenNameError = validateRequiredName(values.givenName, 'givenNameRequired');
  if (givenNameError) {
    errors.givenName = givenNameError;
  } else if (values.givenName.trim().length > patientGivenNameMaxLength) {
    errors.givenName = 'givenNameTooLong';
  }

  const familyNameError = validateRequiredName(values.familyName, 'familyNameRequired');
  if (familyNameError) {
    errors.familyName = familyNameError;
  } else if (values.familyName.trim().length > patientFamilyNameMaxLength) {
    errors.familyName = 'familyNameTooLong';
  }

  const middleNameError = validateOptionalName(values.middleName, patientGivenNameMaxLength, 'givenNameTooLong');
  if (middleNameError) {
    errors.middleName = middleNameError;
  }

  const familyName2Error = validateRequiredName(values.familyName2, 'familyName2Required');
  if (familyName2Error) {
    errors.familyName2 = familyName2Error;
  } else if (values.familyName2.trim().length > patientFamilyNameMaxLength) {
    errors.familyName2 = 'familyNameTooLong';
  }

  if (!values.gender || !genderToOpenmrsCode[values.gender]) {
    errors.gender = 'genderRequired';
  }

  if (usesEstimatedBirthdate) {
    if (
      !estimatedAge ||
      validatePlainNumberInput(estimatedAge, {
        integer: true,
        max: MAX_PATIENT_AGE_YEARS,
        min: 0,
        nonNegative: true,
      }).isInvalid
    ) {
      errors.estimatedAge = estimatedAge ? 'estimatedAgeInvalid' : 'responsibleEstimatedAgeRequired';
    } else if (options.minimumAge && Number(estimatedAge) < options.minimumAge) {
      errors.estimatedAge = getMinimumAgeMessage(options.minimumAge);
    }
  } else {
    const birthdate = getBirthdateParts(values.birthdate);
    const birthdateValidation = birthdate ? validatePatientBirthdate(birthdate) : 'invalid';

    if (!values.birthdate) {
      errors.birthdate = 'birthdayRequired';
    } else if (birthdateValidation === 'future') {
      errors.birthdate = 'birthdayNotInTheFuture';
    } else if (birthdateValidation === 'too-old') {
      errors.birthdate = 'birthdayNotOver140YearsAgo';
    } else if (birthdateValidation !== 'valid' || !birthdate) {
      errors.birthdate = 'birthdayInvalid';
    } else if (options.minimumAge && (calculatePatientAge(birthdate) ?? -1) < options.minimumAge) {
      errors.birthdate = getMinimumAgeMessage(options.minimumAge);
    }
  }

  if (values.phone.trim() && !peruLandlinePhoneRegex.test(values.phone.trim())) {
    errors.phone = 'phoneInvalid';
  }

  if (values.mobilePhone?.trim() && !peruMobilePhoneRegex.test(values.mobilePhone.trim())) {
    errors.mobilePhone = 'mobilePhoneInvalid';
  }

  if (!values.relationshipType?.trim()) {
    errors.relationshipType = 'relationshipTypeRequired';
  }

  const documentError = validateDocument(values, options);
  if (documentError) {
    errors.documentNumber = documentError;
  }

  return errors;
}

export function hasResponsiblePersonFormErrors(errors: ResponsiblePersonValidationErrors) {
  return Object.values(errors).some(Boolean);
}

/** Name of a relative, whether they were already registered or will be saved with the patient. */
export function getRelativeName({ newPerson, relatedPersonName }: RelationshipValue) {
  return formatPersonName(newPerson ? getResponsiblePersonDisplayName(newPerson) : relatedPersonName);
}

export function getResponsiblePersonDisplayName(values: ResponsiblePersonFormValues) {
  return [values.givenName, values.middleName, values.familyName, values.familyName2]
    .map((value) => value.trim())
    .filter(Boolean)
    .join(' ');
}

export function buildResponsiblePersonPayload(
  values: ResponsiblePersonFormValues,
  options: { mobilePhoneAttributeTypeUuid?: string; phoneAttributeTypeUuid?: string } = {},
) {
  const estimatedAge = values.estimatedAge.trim();
  const phone = values.phone.trim();
  const mobilePhone = values.mobilePhone?.trim() ?? '';
  const address =
    typeof values.address === 'string'
      ? values.address.trim()
        ? { address4: values.address.trim() }
        : {}
      : Object.fromEntries(
          Object.entries(values.address ?? {}).filter(([, value]) => typeof value === 'string' && value.trim()),
        );
  const usesEstimatedBirthdate = values.birthdateEstimated ?? !values.birthdate;
  const birthdate = usesEstimatedBirthdate
    ? estimatedAge
      ? estimatePatientBirthdateFromAge(Number(estimatedAge))
      : null
    : getBirthdateParts(values.birthdate);
  const normalizedBirthdate =
    typeof birthdate === 'string' ? birthdate : birthdate ? formatCalendarDate(birthdate) : null;
  const documentNumber = getResponsibleDocumentNumber(values);
  const isUndocumented = values.documentTypeConceptUuid === documentTypeConceptUuids.undocumented;
  const attributes = [
    { attributeType: options.phoneAttributeTypeUuid, value: phone },
    { attributeType: options.mobilePhoneAttributeTypeUuid, value: mobilePhone },
    {
      attributeType: personDocumentTypeAttributeTypeUuid,
      value: documentNumber || isUndocumented ? values.documentTypeConceptUuid : undefined,
    },
    { attributeType: personDocumentNumberAttributeTypeUuid, value: documentNumber },
  ].filter((attribute): attribute is { attributeType: string; value: string } =>
    Boolean(attribute.attributeType && attribute.value),
  );

  return {
    names: [
      {
        givenName: values.givenName.trim(),
        middleName: values.middleName.trim() || undefined,
        familyName: values.familyName.trim(),
        familyName2: values.familyName2.trim() || undefined,
        preferred: true,
      },
    ],
    gender: genderToOpenmrsCode[values.gender],
    ...(normalizedBirthdate
      ? {
          birthdate: normalizedBirthdate,
          birthdateEstimated: usesEstimatedBirthdate,
        }
      : {}),
    ...(attributes.length ? { attributes } : {}),
    ...(Object.keys(address).length
      ? {
          addresses: [
            {
              ...address,
              preferred: true,
            },
          ],
        }
      : {}),
  };
}
