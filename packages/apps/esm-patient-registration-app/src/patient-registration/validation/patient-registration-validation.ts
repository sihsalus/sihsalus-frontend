import {
  calculatePatientAge,
  calendarDateToLocalDate,
  formatCalendarDate,
  getLocalCalendarDate,
  MAX_PATIENT_AGE_MONTHS_REMAINDER,
  MAX_PATIENT_AGE_YEARS,
  parsePatientBirthdate,
  validatePatientBirthdate,
  validatePlainNumberInput,
} from '@openmrs/esm-utils';
import dayjs from 'dayjs';
import mapValues from 'lodash-es/mapValues';
import * as Yup from 'yup';

import { type FieldDefinition, type RegistrationConfig } from '../../config-schema';
import { admissionInformantAttributeTypeUuid, impersonalInformantConceptUuids } from '../identity/identity-documents';
import { patientFamilyNameMaxLength, patientGivenNameMaxLength, patientNamePattern } from '../patient-name-limits';
import { getDatetime } from '../patient-registration.resource';
import {
  type FetchedPatientIdentifierType,
  type FormValues,
  type RelationshipValue,
} from '../patient-registration.types';
import { getPeruIdentifierRule } from '../peru-identifier-validation';
import {
  peruInsuranceAccreditationNotConsultedConceptUuid,
  peruInsuranceAccreditationStatusAttributeTypeUuid,
  peruInsuranceCodeAttributeTypeUuid,
  peruInsuranceSisConceptUuid,
} from '../peru-registration-config';
import { requiresSiasisAdtBundleReview } from '../temporary-sis-affiliation';
import { validateRequiredField } from './required-field-validation';

const t = (key: string, _value: string) => key;

/**
 * Allowed characters for a person name: must start with a Unicode letter and may
 * contain additional letters, combining marks (accents), spaces, hyphens, apostrophes
 * and periods. This blocks digits and symbols such as `@`, `#`, `/`, etc. while still
 * supporting names like "O'Brien", "De la Cruz" or "Jean-Pierre".
 */
const nameRegex = patientNamePattern;
const nameInvalidCharactersMessage = t(
  'nameContainsInvalidCharacters',
  'Name can only contain letters, spaces, hyphens and apostrophes',
);
const nameTooShortMessage = t('nameTooShort', 'Name must be at least 2 characters long');
const givenNameTooLongMessage = t('givenNameTooLong', 'Name must be 150 characters or fewer');
const familyNameTooLongMessage = t('familyNameTooLong', 'Family name must be 100 characters or fewer');
const insuranceAccreditationCheckedAtFieldId = 'insuranceAccreditationCheckedAt';
const insuranceTypeFieldId = 'insuranceType';
const insuranceCodeFieldId = 'insuranceCode';
const insuranceAccreditationDateBeforeBirthdateMessage = t(
  'insuranceAccreditationDateBeforeBirthdate',
  'Insurance accreditation date cannot be before date of birth',
);
const insuranceCodeRequiredForSisMessage = t(
  'insuranceCodeRequiredForSis',
  'El código de afiliación es obligatorio para pacientes del SIS',
);
const temporarySisSiasisBundleNeedsReviewMessage = t(
  'temporarySisSiasisBundleNeedsReview',
  'Revise la afiliación temporal SIS: una cobertura E vigente requiere código e identificador coincidentes, fecha y hora completas, y una fuente de verificación válida',
);

function parseDateOnly(value: unknown) {
  if (!value) {
    return undefined;
  }

  if (value instanceof Date) {
    const parsedDate = dayjs(value);
    return parsedDate.isValid() ? parsedDate.startOf('day') : undefined;
  }

  if (typeof value !== 'string') {
    return undefined;
  }

  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (dateOnlyMatch) {
    const [, yearValue, monthValue, dayValue] = dateOnlyMatch;
    const year = Number(yearValue);
    const month = Number(monthValue);
    const day = Number(dayValue);
    const parsedDate = new Date(year, month - 1, day);

    if (parsedDate.getFullYear() !== year || parsedDate.getMonth() !== month - 1 || parsedDate.getDate() !== day) {
      return undefined;
    }

    return dayjs(parsedDate).startOf('day');
  }

  const parsedDate = dayjs(value);
  return parsedDate.isValid() ? parsedDate.startOf('day') : undefined;
}

export function getPatientBirthdateParts(value: unknown) {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : getLocalCalendarDate(value);
  }

  return typeof value === 'string' ? parsePatientBirthdate(value) : null;
}

function getBirthdateValidation(value: Date | undefined, originalValue: unknown) {
  if (!value) {
    return 'invalid';
  }

  const birthdate = getPatientBirthdateParts(typeof originalValue === 'string' ? originalValue : value);
  return birthdate ? validatePatientBirthdate(birthdate) : 'invalid';
}

function getOriginalValidationValue(context: object) {
  return (context as { originalValue?: unknown }).originalValue;
}

function transformPlainInteger(value: unknown, originalValue: unknown) {
  if (originalValue === '' || originalValue === null || originalValue === undefined) {
    return undefined;
  }

  return validatePlainNumberInput(String(originalValue)).isInvalidFormat ? Number.NaN : value;
}

function transformPatientBirthdate(value: unknown, originalValue: unknown) {
  if (originalValue === '' || originalValue === null || originalValue === undefined) {
    return undefined;
  }

  if (typeof originalValue === 'string') {
    const birthdate = parsePatientBirthdate(originalValue);
    return birthdate ? calendarDateToLocalDate(birthdate) : new Date(Number.NaN);
  }

  return value;
}

function buildIdentifierFormatRegex(format?: string): RegExp | undefined {
  if (!format) {
    return undefined;
  }
  try {
    return new RegExp(format);
  } catch {
    return undefined;
  }
}

function buildPersonAttributeValidationSchema(config: RegistrationConfig) {
  const attributeSchemas = Object.fromEntries(
    (config.fieldDefinitions ?? [])
      .filter(
        (field) =>
          field.type === 'person attribute' && !!field.uuid && (!!field.validation || field.inputType === 'date'),
      )
      .map((field) => {
        const formatRegex = buildIdentifierFormatRegex(field.validation?.matches);
        let schema = Yup.string().nullable();

        if (field.validation?.required) {
          schema = schema.required(t('fieldRequired', 'Field is required'));
        }

        if (formatRegex) {
          schema = schema.test('person-attribute-format', t('invalidInput', 'Invalid Input'), (value) => {
            if (!value) {
              return true;
            }

            return formatRegex.test(value.trim());
          });
        }

        if (field.inputType === 'date') {
          schema = schema
            .test(
              'person-attribute-date',
              t('invalidDate', 'Invalid date'),
              (value) => !value || !!parseDateOnly(value),
            )
            .test(
              'person-attribute-date-not-in-future',
              t('dateCannotBeInFuture', 'Date cannot be in future'),
              (value) => {
                const parsedDate = parseDateOnly(value);
                return field.allowFutureDates !== false || !parsedDate || !parsedDate.isAfter(dayjs(), 'day');
              },
            )
            .test('person-attribute-date-not-in-past', t('dateCannotBeInPast', 'Date cannot be in past'), (value) => {
              const parsedDate = parseDateOnly(value);
              return field.allowPastDates !== false || !parsedDate || !parsedDate.isBefore(dayjs(), 'day');
            });
        }

        return [field.uuid, schema];
      }),
  );

  return Yup.object(attributeSchemas);
}

function buildRegistrationObsValidationSchema(config: RegistrationConfig) {
  const obsSchemas = Object.fromEntries(
    (config.fieldDefinitions ?? [])
      .filter((field) => field.type === 'obs' && !!field.uuid && field.validation?.required)
      .map((field) => [
        field.uuid,
        Yup.mixed().test('required', t('fieldRequired', 'Field is required'), (value) => !validateRequiredField(value)),
      ]),
  );

  return Yup.object(obsSchemas);
}

function buildCustomAddressValidationSchema(config: RegistrationConfig) {
  return Object.fromEntries(
    (config.fieldDefinitions ?? [])
      .filter((field) => field.type === 'address' && field.validation?.required)
      .map((field) => [field.id, Yup.string().required(t('fieldRequired', 'Field is required'))]),
  );
}

function getPersonAttributeFieldUuid(config: RegistrationConfig, fieldId: string) {
  return config.fieldDefinitions?.find((field) => field.type === 'person attribute' && field.id === fieldId)?.uuid;
}

function getAttributeValue(values: FormValues | undefined, attributeTypeUuid: FieldDefinition['uuid'] | undefined) {
  return attributeTypeUuid ? values?.attributes?.[attributeTypeUuid] : undefined;
}

export function isMinorPatient(
  values: Pick<FormValues, 'birthdate' | 'birthdateEstimated' | 'yearsEstimated'> &
    Partial<Pick<FormValues, 'monthsEstimated'>>,
) {
  if (values.birthdateEstimated) {
    return (
      (typeof values.yearsEstimated === 'number' && values.yearsEstimated < 18) ||
      ((values.yearsEstimated === '' || values.yearsEstimated == null) && typeof values.monthsEstimated === 'number')
    );
  }

  if (!values.birthdate) {
    return false;
  }

  const birthdate = getPatientBirthdateParts(values.birthdate);
  const age = birthdate ? calculatePatientAge(birthdate) : null;
  return age != null && age < 18;
}

function getAgeFromBirthdate(birthdate?: string) {
  const parsedBirthdate = birthdate ? parsePatientBirthdate(birthdate) : null;
  return parsedBirthdate ? (calculatePatientAge(parsedBirthdate) ?? undefined) : undefined;
}

/**
 * A relationship row points to a person either because an existing person was selected
 * (`relatedPersonUuid`) or because a new responsible person is pending creation at
 * submit time (`newPerson`, created together with its relationship to avoid orphans).
 */
export function hasRelatedPerson(relationship: RelationshipValue) {
  return !!relationship.relatedPersonUuid || (relationship.action === 'ADD' && !!relationship.newPerson);
}

export function hasResponsibleRelationship(
  relationships: Array<RelationshipValue> | undefined,
  _minorResponsibleRelationshipTypes: Array<string> = [],
) {
  return relationships?.some((relationship) => isValidResponsibleRelationship(relationship)) ?? false;
}

const fatherRelationshipTypeUuid = '8d91a210-c2cc-11de-8d13-0010c6dffd0f';
const motherRelationshipTypeUuid = 'e6be4def-dbc8-462a-8714-53da66903cb8';

function normalizeRelationshipLabel(value?: string) {
  return (value ?? '')
    .trim()
    .toLocaleLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '');
}

function isActiveCompleteRelationship(relationship: RelationshipValue) {
  return relationship.action !== 'DELETE' && !!relationship.relationshipType && hasRelatedPerson(relationship);
}

function isSelectedResponsibleRelationship(relationship: RelationshipValue) {
  return isActiveCompleteRelationship(relationship) && relationship.isCompanion;
}

function hasMultipleRelationshipsOfType(
  relationships: Array<RelationshipValue> | undefined,
  expectedRelationshipTypeUuid: string,
  relationshipLabels: Array<string>,
) {
  const matchingRelationships =
    relationships?.filter((relationship) => {
      if (!isActiveCompleteRelationship(relationship)) {
        return false;
      }

      const [relationshipTypeUuid, direction] = relationship.relationshipType.split('/');
      return (
        (relationshipTypeUuid === expectedRelationshipTypeUuid && direction === 'aIsToB') ||
        relationshipLabels.includes(normalizeRelationshipLabel(relationship.relation))
      );
    }) ?? [];

  return matchingRelationships.length > 1;
}

export function hasMultipleFatherRelationships(relationships: Array<RelationshipValue> | undefined) {
  return hasMultipleRelationshipsOfType(relationships, fatherRelationshipTypeUuid, ['father', 'padre']);
}

export function hasMultipleMotherRelationships(relationships: Array<RelationshipValue> | undefined) {
  return hasMultipleRelationshipsOfType(relationships, motherRelationshipTypeUuid, ['mother', 'madre']);
}

export function hasMultiplePrimaryResponsiblePersons(relationships: Array<RelationshipValue> | undefined) {
  return (
    (relationships?.filter((relationship) => isActiveCompleteRelationship(relationship) && relationship.isCompanion)
      .length ?? 0) > 1
  );
}

const adultAge = 18;
/** Below this age a mistyped birth date is likelier than a parent. */
const minimumParentAge = 10;

/**
 * Parents answer for their child whatever their age: NTS 139-MINSA (4.2.1) asks for the mother or the father of a
 * minor without an age limit, and NTS 238-MINSA (6.9.1) follows the children of adolescent parents. Anybody else
 * must be an adult.
 */
export function getMinimumResponsibleAge(relationshipType?: string) {
  const isParent = [motherRelationshipTypeUuid, fatherRelationshipTypeUuid].some(
    (relationshipTypeUuid) => relationshipType === `${relationshipTypeUuid}/aIsToB`,
  );

  return isParent ? minimumParentAge : adultAge;
}

function getResponsibleAge({ newPerson, relatedPersonAge, relatedPersonBirthdate }: RelationshipValue) {
  const newPersonBirthdate = newPerson?.birthdate;
  if (newPerson?.birthdateEstimated === false && newPersonBirthdate) {
    return getAgeFromBirthdate(
      newPersonBirthdate instanceof Date
        ? formatCalendarDate(getLocalCalendarDate(newPersonBirthdate))
        : newPersonBirthdate,
    );
  }

  const estimatedAge = newPerson?.estimatedAge?.trim();
  if (estimatedAge) {
    return Number(estimatedAge);
  }

  return relatedPersonBirthdate ? getAgeFromBirthdate(relatedPersonBirthdate) : relatedPersonAge;
}

/** Whether the person was chosen as responsible and has the age to be so. */
function isValidResponsibleRelationship(relationship: RelationshipValue) {
  const age = getResponsibleAge(relationship);

  return (
    isSelectedResponsibleRelationship(relationship) &&
    typeof age === 'number' &&
    age >= getMinimumResponsibleAge(relationship.relationshipType)
  );
}

export function isUnderageResponsibleRelationship(
  relationship: RelationshipValue,
  _minorResponsibleRelationshipTypes: Array<string> = [],
) {
  const age = getResponsibleAge(relationship);

  return (
    isSelectedResponsibleRelationship(relationship) &&
    typeof age === 'number' &&
    age < getMinimumResponsibleAge(relationship.relationshipType)
  );
}

export function hasUnderageResponsibleRelationship(
  relationships: Array<RelationshipValue> | undefined,
  minorResponsibleRelationshipTypes: Array<string> = [],
) {
  return (
    relationships?.some((relationship) =>
      isUnderageResponsibleRelationship(relationship, minorResponsibleRelationshipTypes),
    ) ?? false
  );
}

export function hasResponsibleRelationshipWithUnknownAge(
  relationships: Array<RelationshipValue> | undefined,
  _minorResponsibleRelationshipTypes: Array<string> = [],
) {
  return (
    relationships?.some(
      (relationship) =>
        isSelectedResponsibleRelationship(relationship) &&
        !isValidResponsibleRelationship(relationship) &&
        !isUnderageResponsibleRelationship(relationship),
    ) ?? false
  );
}

/**
 * Position of the only relative being added who can be the responsible person, while nobody was chosen.
 * Returns -1 when there are several to choose from, or none.
 */
export function getOnlyPossibleResponsibleIndex(relationships: Array<RelationshipValue> | undefined) {
  if (relationships?.some((relationship) => isSelectedResponsibleRelationship(relationship))) {
    return -1;
  }

  const [index, ...otherIndexes] = (relationships ?? []).flatMap((relationship, relationshipIndex) =>
    isValidResponsibleRelationship({ ...relationship, isCompanion: true }) ? [relationshipIndex] : [],
  );

  return !otherIndexes.length && relationships?.[index]?.action === 'ADD' ? index : -1;
}

/** Person attribute and value that mark a patient whose name is not known. Boolean attributes use 'true'. */
export function getUnidentifiedPatientMarker(config: Pick<RegistrationConfig, 'fieldConfigurations'>) {
  const nameConfiguration = config.fieldConfigurations?.name;

  return {
    attributeTypeUuid: nameConfiguration?.unidentifiedPatientAttributeTypeUuid,
    value: nameConfiguration?.unidentifiedPatientAttributeValue || 'true',
  };
}

export function isUnidentifiedPatient(
  values: Pick<FormValues, 'attributes'> | undefined,
  config: Pick<RegistrationConfig, 'fieldConfigurations'>,
) {
  const { attributeTypeUuid, value } = getUnidentifiedPatientMarker(config);

  return !!attributeTypeUuid && values?.attributes?.[attributeTypeUuid] === value;
}

/** An unidentified patient brought by an authority or by nobody has no person to register as responsible. */
export function hasImpersonalInformant(
  values: Pick<FormValues, 'attributes'> | undefined,
  config: Pick<RegistrationConfig, 'fieldConfigurations'>,
) {
  const informant = values?.attributes?.[admissionInformantAttributeTypeUuid];

  return (
    Object.values(impersonalInformantConceptUuids).some((conceptUuid) => conceptUuid === informant) &&
    isUnidentifiedPatient(values, config)
  );
}

function hasActiveRelationship(relationships: Array<RelationshipValue> | undefined) {
  return (
    relationships?.some(
      (relationship) =>
        relationship.action !== 'DELETE' && hasRelatedPerson(relationship) && !!relationship.relationshipType,
    ) ?? false
  );
}

/** Somebody has to answer for a minor and for a patient whose name is not known, unless no relative brought them. */
export function needsResponsiblePerson(values: FormValues, config: Pick<RegistrationConfig, 'fieldConfigurations'>) {
  return (isMinorPatient(values) || isUnidentifiedPatient(values, config)) && !hasImpersonalInformant(values, config);
}

/** A minor needs one person chosen as responsible. For an unidentified adult any relative is enough. */
export function isResponsiblePersonMissing(
  values: FormValues,
  config: Pick<RegistrationConfig, 'fieldConfigurations'>,
) {
  return (
    needsResponsiblePerson(values, config) &&
    !(isMinorPatient(values)
      ? hasResponsibleRelationship(values.relationships)
      : hasActiveRelationship(values.relationships))
  );
}

export function getValidationSchema(
  config: RegistrationConfig,
  identifierTypes: Array<FetchedPatientIdentifierType> = [],
  initialValues?: FormValues,
) {
  const insuranceAccreditationCheckedAtAttributeUuid = getPersonAttributeFieldUuid(
    config,
    insuranceAccreditationCheckedAtFieldId,
  );
  const insuranceTypeAttributeUuid = getPersonAttributeFieldUuid(config, insuranceTypeFieldId);
  const insuranceCodeAttributeUuid = getPersonAttributeFieldUuid(config, insuranceCodeFieldId);

  return Yup.object({
    ...buildCustomAddressValidationSchema(config),
    givenName: Yup.string()
      .required(t('givenNameRequired', 'Given name is required'))
      .min(2, nameTooShortMessage)
      .max(patientGivenNameMaxLength, givenNameTooLongMessage)
      .matches(nameRegex, { message: nameInvalidCharactersMessage, excludeEmptyString: true }),
    familyName: Yup.string()
      .required(t('familyNameRequired', 'Family name is required'))
      .min(2, nameTooShortMessage)
      .max(patientFamilyNameMaxLength, familyNameTooLongMessage)
      .matches(nameRegex, { message: nameInvalidCharactersMessage, excludeEmptyString: true }),
    middleName: Yup.string()
      .max(patientGivenNameMaxLength, givenNameTooLongMessage)
      .matches(nameRegex, { message: nameInvalidCharactersMessage, excludeEmptyString: true }),
    familyName2: (config.fieldConfigurations.name.requireFamilyName2
      ? Yup.string()
          .required(t('familyName2Required', 'Second family name is required'))
          .min(2, nameTooShortMessage)
          .max(patientFamilyNameMaxLength, familyNameTooLongMessage)
      : Yup.string().notRequired()
    )
      .max(patientFamilyNameMaxLength, familyNameTooLongMessage)
      .matches(nameRegex, { message: nameInvalidCharactersMessage, excludeEmptyString: true }),
    additionalGivenName: Yup.string()
      .max(patientGivenNameMaxLength, givenNameTooLongMessage)
      .matches(nameRegex, { message: nameInvalidCharactersMessage, excludeEmptyString: true })
      .when('addNameInLocalLanguage', {
        is: true,
        // biome-ignore lint/suspicious/noThenProperty: Yup's conditional schema API requires the `then` property.
        then: Yup.string()
          .required(t('givenNameRequired', 'Given name is required'))
          .min(2, nameTooShortMessage)
          .max(patientGivenNameMaxLength, givenNameTooLongMessage),
        otherwise: Yup.string().notRequired(),
      }),
    additionalMiddleName: Yup.string().max(patientGivenNameMaxLength, givenNameTooLongMessage).matches(nameRegex, {
      message: nameInvalidCharactersMessage,
      excludeEmptyString: true,
    }),
    additionalFamilyName: Yup.string()
      .max(patientFamilyNameMaxLength, familyNameTooLongMessage)
      .matches(nameRegex, { message: nameInvalidCharactersMessage, excludeEmptyString: true })
      .when('addNameInLocalLanguage', {
        is: true,
        // biome-ignore lint/suspicious/noThenProperty: Yup's conditional schema API requires the `then` property.
        then: Yup.string()
          .required(t('familyNameRequired', 'Family name is required'))
          .min(2, nameTooShortMessage)
          .max(patientFamilyNameMaxLength, familyNameTooLongMessage),
        otherwise: Yup.string().notRequired(),
      }),
    additionalFamilyName2: Yup.string().max(patientFamilyNameMaxLength, familyNameTooLongMessage).matches(nameRegex, {
      message: nameInvalidCharactersMessage,
      excludeEmptyString: true,
    }),
    gender: Yup.string()
      .oneOf(
        config.fieldConfigurations.gender.map((g) => g.value),
        t('genderUnspecified', 'Gender unspecified'),
      )
      .required(t('genderRequired', 'Gender is required')),
    birthdate: Yup.date().when('birthdateEstimated', {
      is: false,
      // biome-ignore lint/suspicious/noThenProperty: Yup's conditional schema API requires the `then` property.
      then: Yup.date()
        .transform(transformPatientBirthdate)
        .typeError(t('birthdayInvalid', 'Enter a valid date of birth'))
        .required(t('birthdayRequired', 'Birthday is required'))
        .test('birthdate-valid', t('birthdayInvalid', 'Enter a valid date of birth'), function (value) {
          return !value || getBirthdateValidation(value, getOriginalValidationValue(this)) !== 'invalid';
        })
        .test('birthdate-not-in-future', t('birthdayNotInTheFuture', 'Birthday cannot be in future'), function (value) {
          return getBirthdateValidation(value, getOriginalValidationValue(this)) !== 'future';
        })
        .test(
          'birthdate-not-too-old',
          t('birthdayNotOver140YearsAgo', 'Birthday cannot be more than 140 years ago'),
          function (value) {
            return getBirthdateValidation(value, getOriginalValidationValue(this)) !== 'too-old';
          },
        )
        .nullable(),
      otherwise: Yup.date().nullable(),
    }),
    yearsEstimated: Yup.number().when('birthdateEstimated', {
      is: true,
      // biome-ignore lint/suspicious/noThenProperty: Yup's conditional schema API requires the `then` property.
      then: Yup.number()
        .transform(transformPlainInteger)
        .typeError(t('estimatedAgeInvalid', 'Estimated age must be a whole number between 0 and 140'))
        .test('estimated-age-required', t('yearsEstimateRequired', 'Estimated years required'), function (years) {
          return years != null || (this.parent.monthsEstimated != null && this.parent.monthsEstimated !== '');
        })
        .integer(t('estimatedYearsMustBeInteger', 'Estimated years must be a whole number'))
        .min(0, t('negativeYears', 'Estimated years cannot be negative'))
        .max(MAX_PATIENT_AGE_YEARS, t('nonsensicalYears', 'Estimated years cannot be more than 140')),
      otherwise: Yup.number().nullable(),
    }),
    monthsEstimated: Yup.number().when('birthdateEstimated', {
      is: true,
      // biome-ignore lint/suspicious/noThenProperty: Yup's conditional schema API requires the `then` property.
      then: Yup.number()
        .transform(transformPlainInteger)
        .typeError(t('estimatedMonthsInvalid', 'Estimated months must be a whole number between 0 and 11'))
        .integer(t('estimatedMonthsInvalid', 'Estimated months must be a whole number between 0 and 11'))
        .min(0, t('negativeMonths', 'Estimated months cannot be negative'))
        .max(
          MAX_PATIENT_AGE_MONTHS_REMAINDER,
          t('estimatedMonthsInvalid', 'Estimated months must be a whole number between 0 and 11'),
        )
        .test(
          'estimated-age-not-over-maximum',
          t('estimatedAgeOverMaximum', 'Estimated age cannot be more than 140 years'),
          function (months) {
            const years = Number(this.parent.yearsEstimated ?? 0);
            return years < MAX_PATIENT_AGE_YEARS || !months;
          },
        ),
      otherwise: Yup.number().nullable(),
    }),
    isDead: Yup.boolean(),
    deathDate: Yup.date()
      .when('isDead', {
        is: true,
        // biome-ignore lint/suspicious/noThenProperty: Yup's conditional schema API requires the `then` property.
        then: Yup.date().required(t('deathDateRequired', 'Death date is required')),
        otherwise: Yup.date().nullable(),
      })
      .max(new Date(), 'deathDateInFuture')
      .test(
        'deathDate-after-birthdate',
        t('deathdayInvalidDate', 'Death date and time cannot be before the birthday'),
        function (value) {
          const { birthdate } = this.parent;
          if (birthdate && value) {
            return !dayjs(value).startOf('day').isBefore(dayjs(birthdate).startOf('day'));
          }
          return true;
        },
      )
      .test('deathDate-before-today', t('deathDateInFuture', 'Death date cannot be in future'), function (value) {
        const { deathTime, deathTimeFormat } = this.parent;
        if (value && deathTime && deathTimeFormat && /^(1[0-2]|0?[1-9]):([0-5]?[0-9])$/.test(deathTime)) {
          return dayjs(getDatetime(value, deathTime, deathTimeFormat)).isBefore(dayjs());
        }
        return true;
      }),
    deathTime: Yup.string()
      .when('isDead', {
        is: true,
        // biome-ignore lint/suspicious/noThenProperty: Yup's conditional schema API requires the `then` property.
        then: Yup.string().required(t('deathTimeRequired', 'Death time is required')),
        otherwise: Yup.string().nullable(),
      })
      .matches(/^(1[0-2]|0?[1-9]):([0-5]?[0-9])$/, t('deathTimeInvalid', "Time doesn't match the format 'hh:mm'")),

    deathTimeFormat: Yup.string()
      .when('isDead', {
        is: true,
        // biome-ignore lint/suspicious/noThenProperty: Yup's conditional schema API requires the `then` property.
        then: Yup.string().required(t('deathTimeFormatRequired', 'Time format is required')),
        otherwise: Yup.string().nullable(),
      })
      .oneOf(['AM', 'PM'], t('deathTimeFormatInvalid', 'Time format is invalid')),

    deathCause: Yup.string().when('isDead', {
      is: true,
      // biome-ignore lint/suspicious/noThenProperty: Yup's conditional schema API requires the `then` property.
      then: Yup.string().required(t('deathCauseRequired', 'Cause of death is required')),
      otherwise: Yup.string().nullable(),
    }),
    nonCodedCauseOfDeath: Yup.string().when(['isDead', 'deathCause'], {
      is: (isDead, deathCause) => isDead && deathCause === config.freeTextFieldConceptUuid,
      // biome-ignore lint/suspicious/noThenProperty: Yup's conditional schema API requires the `then` property.
      then: Yup.string().required(t('nonCodedCauseOfDeathRequired', 'Cause of death is required')),
      otherwise: Yup.string().nullable(),
    }),
    email: Yup.string().optional().email(t('invalidEmail', 'Invalid email')),
    attributes: buildPersonAttributeValidationSchema(config),
    obs: buildRegistrationObsValidationSchema(config),
    identifiers: Yup.lazy((obj: FormValues['identifiers']) =>
      Yup.object(
        mapValues(obj, (identifier, fieldName) => {
          const identifierType = identifierTypes.find(
            (type) => type.fieldName === fieldName || type.uuid === identifier?.identifierTypeUuid,
          );
          const identifierValueRequired = Boolean(
            identifier?.required || config.defaultPatientIdentifierTypes?.includes(identifier?.identifierTypeUuid),
          );
          const peruIdentifierRule = getPeruIdentifierRule(identifierType, identifier);
          const formatRegex = peruIdentifierRule?.pattern ?? buildIdentifierFormatRegex(identifierType?.format);

          return Yup.object({
            required: Yup.bool(),
            identifierValue: Yup.string()
              .test(
                'identifier-required',
                t('identifierValueRequired', 'Identifier value is required'),
                (value) => !identifierValueRequired || Boolean(value?.trim()),
              )
              .test(
                'identifier-format',
                peruIdentifierRule
                  ? t(peruIdentifierRule.messageKey, peruIdentifierRule.message)
                  : t('identifierInvalidFormat', 'Identifier does not match the expected format'),
                function (value) {
                  // Skip when there is no backend format, the field is empty, or the value
                  // is auto-generated by the server (validated server-side).
                  if (!formatRegex || !value || value === 'auto-generated') {
                    return true;
                  }
                  return formatRegex.test(value.trim());
                },
              ),
          });
        }),
      ),
    ),
    relationships: Yup.array()
      .of(
        Yup.object()
          .shape({
            relatedPersonUuid: Yup.string(),
            relationshipType: Yup.string().required(
              t('relationshipTypeRequired', 'Select the relationship to the patient before registering the person'),
            ),
          })
          .test(
            'related-person-selected-or-pending',
            t('relationshipPersonMustExist', 'Choose the family member from the search or complete their details'),
            (relationship) => hasRelatedPerson(relationship as RelationshipValue),
          ),
      )
      .test(
        'patient-has-only-one-father',
        t('patientCanOnlyHaveOneFather', 'The patient can only have one father'),
        (relationships?: Array<RelationshipValue>) => !hasMultipleFatherRelationships(relationships),
      )
      .test(
        'patient-has-only-one-mother',
        t('patientCanOnlyHaveOneMother', 'The patient can only have one mother'),
        (relationships?: Array<RelationshipValue>) => !hasMultipleMotherRelationships(relationships),
      )
      .test(
        'patient-has-only-one-primary-responsible',
        t('patientCanOnlyHaveOnePrimaryResponsible', 'Select only one primary responsible person'),
        (relationships?: Array<RelationshipValue>) => !hasMultiplePrimaryResponsiblePersons(relationships),
      )
      .test(
        'responsible-relationship-must-be-adult',
        t('responsiblePersonMustBeAdult', 'Responsible person must be an adult'),
        (relationships?: Array<RelationshipValue>) =>
          !hasUnderageResponsibleRelationship(
            relationships,
            config.relationshipOptions?.minorResponsibleRelationshipTypes,
          ),
      )
      .test(
        'responsible-relationship-age-must-be-known',
        t('responsiblePersonAgeUnknown', 'The responsible person must have a known age or date of birth'),
        function (relationships?: Array<RelationshipValue>) {
          const values = this.parent as FormValues;
          return (
            !isMinorPatient(values) ||
            !hasResponsibleRelationshipWithUnknownAge(
              relationships,
              config.relationshipOptions?.minorResponsibleRelationshipTypes,
            )
          );
        },
      )
      .test(
        'responsible-relationship-required-for-minors',
        t(
          'responsibleRelationshipRequiredForMinor',
          'For minors, record a responsible family member, guardian, or legal representative.',
        ),
        function (relationships?: Array<RelationshipValue>) {
          const values = this.parent as FormValues;
          return (
            !isMinorPatient(values) ||
            hasImpersonalInformant(values, config) ||
            hasUnderageResponsibleRelationship(
              relationships,
              config.relationshipOptions?.minorResponsibleRelationshipTypes,
            ) ||
            hasResponsibleRelationshipWithUnknownAge(
              relationships,
              config.relationshipOptions?.minorResponsibleRelationshipTypes,
            ) ||
            hasResponsibleRelationship(relationships, config.relationshipOptions?.minorResponsibleRelationshipTypes)
          );
        },
      )
      .test(
        'responsible-required-for-unidentified-patient',
        t(
          'responsibleRequiredForUnidentifiedPatient',
          'A responsible person or institution is required for unidentified patients',
        ),
        function (relationships?: Array<RelationshipValue>) {
          const values = this.parent as FormValues;
          return (
            !isUnidentifiedPatient(values, config) ||
            hasImpersonalInformant(values, config) ||
            hasActiveRelationship(relationships)
          );
        },
      ),
  })
    .test(
      'insurance-accreditation-date-after-birthdate',
      insuranceAccreditationDateBeforeBirthdateMessage,
      function (values) {
        const formValues = values as unknown as FormValues | undefined;
        const insuranceAccreditationCheckedAt = parseDateOnly(
          getAttributeValue(formValues, insuranceAccreditationCheckedAtAttributeUuid),
        );
        const birthdate = parseDateOnly(formValues?.birthdate);

        if (
          !insuranceAccreditationCheckedAt ||
          !birthdate ||
          !insuranceAccreditationCheckedAt.isBefore(birthdate, 'day')
        ) {
          return true;
        }

        return this.createError({
          path: `attributes.${insuranceAccreditationCheckedAtAttributeUuid}`,
          message: insuranceAccreditationDateBeforeBirthdateMessage,
        });
      },
    )
    .test('sis-requires-insurance-code', insuranceCodeRequiredForSisMessage, function (values) {
      // NTS 139: la filiación de la HC debe incluir los datos del seguro, y el FUA
      // es declaración jurada — un afiliado SIS sin código se rechaza al facturar.
      const formValues = values as unknown as FormValues | undefined;

      if (!insuranceTypeAttributeUuid || !insuranceCodeAttributeUuid) {
        return true;
      }

      const insuranceType = getAttributeValue(formValues, insuranceTypeAttributeUuid);
      if (insuranceType !== peruInsuranceSisConceptUuid) {
        return true;
      }

      const insuranceCode = getAttributeValue(formValues, insuranceCodeAttributeUuid);
      if (typeof insuranceCode === 'string' && insuranceCode.trim()) {
        return true;
      }

      // A clean reset to "No consultada" deliberately removes the previous
      // accreditation code/evidence and may be saved for later verification.
      if (
        formValues?.attributes?.[peruInsuranceAccreditationStatusAttributeTypeUuid] ===
        peruInsuranceAccreditationNotConsultedConceptUuid
      ) {
        return true;
      }

      return this.createError({
        path: `attributes.${insuranceCodeAttributeUuid}`,
        message: insuranceCodeRequiredForSisMessage,
      });
    })
    .test('siasis-adt-bundle-consistent', temporarySisSiasisBundleNeedsReviewMessage, function (values) {
      const formValues = values as unknown as FormValues | undefined;
      if (!requiresSiasisAdtBundleReview(formValues, identifierTypes, initialValues)) {
        return true;
      }

      return this.createError({
        path: `attributes.${insuranceCodeAttributeUuid ?? peruInsuranceCodeAttributeTypeUuid}`,
        message: temporarySisSiasisBundleNeedsReviewMessage,
      });
    });
}
