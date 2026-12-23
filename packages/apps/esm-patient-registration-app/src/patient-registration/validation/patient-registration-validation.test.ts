import { getConfig } from '@openmrs/esm-framework';
import dayjs from 'dayjs';

import { type RegistrationConfig } from '../../config-schema';
import { admissionInformantAttributeTypeUuid, impersonalInformantConceptUuids } from '../identity/identity-documents';
import type { RelationshipValue } from '../patient-registration.types';
import {
  peruDniPatientIdentifierTypeUuid,
  peruInsuranceAccreditationActiveConceptUuid,
  peruInsuranceAccreditationInactiveConceptUuid,
  peruInsuranceAccreditationNotConsultedConceptUuid,
  peruInsuranceAccreditationPendingConceptUuid,
  peruInsuranceAccreditationStatusAttributeTypeUuid,
  peruInsuranceVerificationMethodAttributeTypeUuid,
  peruNationalityConceptUuid,
  peruTemporaryAffiliationPatientIdentifierTypeUuid,
} from '../peru-registration-config';

import {
  getOnlyPossibleResponsibleIndex,
  getValidationSchema,
  isMinorPatient,
} from './patient-registration-validation';

const mockGetConfig = vi.mocked(getConfig);
const phoneAttributeUuid = '14d4f066-15f5-102d-96e4-000c29c2a5d7';
const mobilePhoneAttributeUuid = 'fee4e8ef-aef8-4bb9-8ed0-7ded6055c61f';
const emailAttributeUuid = '4bdf3a33-2f63-11f0-8ab4-1a7535b1b3e8';
const insuranceAccreditationCheckedAtAttributeUuid = '9b3df0a1-0c58-4f55-9868-9c38f1db1006';
const insuranceTypeAttributeUuid = '56188294-b42c-481d-a987-4b495116c580';
const insuranceCodeAttributeUuid = '374b130f-7457-476f-87b1-f182aa77c434';
const sisConceptUuid = '97c6e901-7570-4ab8-a9c0-9cf2b0f5bc0c';
const nationalityAttributeUuid = '9b3df0a1-0c58-4f55-9868-9c38f1db1007';

const guardianRelationshipType = '057de23f-3d9c-4314-9391-4452970739c6/aIsToB';
const motherRelationshipType = 'e6be4def-dbc8-462a-8714-53da66903cb8/aIsToB';

describe('getOnlyPossibleResponsibleIndex', () => {
  const buildRelative = (overrides: Partial<RelationshipValue>): RelationshipValue => ({
    action: 'ADD',
    relatedPersonUuid: 'synthetic-relative',
    relatedPersonAge: 40,
    relationshipType: motherRelationshipType,
    ...overrides,
  });
  const brother = buildRelative({ relatedPersonAge: 5, relationshipType: 'synthetic-sibling/aIsToB' });

  it('finds the only relative being added who can answer for the patient', () => {
    expect(getOnlyPossibleResponsibleIndex([brother, buildRelative({})])).toBe(1);
  });

  it.each([
    ['nobody was added', undefined],
    ['nobody can be responsible', [brother]],
    ['there are several candidates', [buildRelative({}), buildRelative({})]],
    ['somebody was already chosen', [buildRelative({}), { ...buildRelative({}), isCompanion: true }]],
    ['the only candidate was saved without being chosen', [buildRelative({ action: undefined, uuid: 'saved' })]],
  ])('leaves the decision to the person when %s', (_case, relationships) => {
    expect(getOnlyPossibleResponsibleIndex(relationships)).toBe(-1);
  });
});

describe('Patient registration validation', () => {
  beforeEach(() => {
    mockGetConfig.mockResolvedValue({
      fieldConfigurations: {
        name: {
          requireFamilyName2: false,
          unidentifiedPatientAttributeTypeUuid: 'unknown-patient-attribute',
        },
        gender: [
          {
            label: 'M',
            value: 'male',
          },
          {
            label: 'F',
            value: 'female',
          },
          {
            label: 'O',
            value: 'other',
          },
          {
            label: 'U',
            value: 'unknown',
          },
        ],
      },
      relationshipOptions: {
        minorResponsibleRelationshipTypes: [
          'e6be4def-dbc8-462a-8714-53da66903cb8/aIsToB',
          '8d91a210-c2cc-11de-8d13-0010c6dffd0f/aIsToB',
          '057de23f-3d9c-4314-9391-4452970739c6/aIsToB',
        ],
      },
      fieldDefinitions: [
        {
          id: 'phone',
          type: 'person attribute',
          uuid: phoneAttributeUuid,
          showHeading: false,
          validation: {
            required: false,
            matches: '^(?:(?:\\+51)?[1-8][0-9]{7}|0[1-8][0-9]{7})$',
          },
        },
        {
          id: 'mobilePhone',
          type: 'person attribute',
          uuid: mobilePhoneAttributeUuid,
          showHeading: false,
          validation: {
            required: false,
            matches: '^(?:\\+51)?9[0-9]{8}$',
          },
        },
        {
          id: 'email',
          type: 'person attribute',
          uuid: emailAttributeUuid,
          showHeading: false,
          validation: {
            required: false,
            matches: '^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$',
          },
        },
        {
          id: 'insuranceAccreditationCheckedAt',
          type: 'person attribute',
          uuid: insuranceAccreditationCheckedAtAttributeUuid,
          inputType: 'date',
          allowFutureDates: false,
          showHeading: false,
        },
        {
          id: 'insuranceType',
          type: 'person attribute',
          uuid: insuranceTypeAttributeUuid,
          showHeading: false,
        },
        {
          id: 'insuranceCode',
          type: 'person attribute',
          uuid: insuranceCodeAttributeUuid,
          showHeading: false,
        },
        {
          id: 'nationality',
          type: 'person attribute',
          uuid: nationalityAttributeUuid,
          showHeading: false,
          validation: {
            required: false,
            matches: '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$',
          },
        },
      ],
    });
  });

  const validFormValues = {
    additionalFamilyName: '',
    additionalFamilyName2: '',
    additionalGivenName: '',
    birthdate: new Date('1990-01-01'),
    birthdateEstimated: false,
    isDead: false,
    causeOfDeath: null,
    deathDate: null,
    email: 'john.doe@example.com',
    familyName: 'Doe',
    familyName2: '',
    gender: 'male',
    givenName: 'John',
    identifiers: {
      nationalId: {
        required: true,
        identifierValue: '123456789',
      },
      passportId: {
        required: false,
        identifierValue: '',
      },
    },
    relationships: [],
    attributes: {},
  };

  const validateFormValues = async (formValues, identifierTypes = [], initialValues?) => {
    const config = (await getConfig('@openmrs/esm-patient-registration-app')) as unknown as RegistrationConfig;

    const validationSchema = getValidationSchema(config, identifierTypes, initialValues);
    try {
      await validationSchema.validate(formValues, { abortEarly: false });
    } catch (err) {
      return err;
    }
  };

  it('should allow valid form values', async () => {
    const validationError = await validateFormValues(validFormValues);
    expect(validationError).toBeFalsy();
  });

  it('should require givenName', async () => {
    const invalidFormValues = {
      ...validFormValues,
      givenName: '',
    };
    const validationError = await validateFormValues(invalidFormValues);
    expect(validationError.errors).toContain('givenNameRequired');
  });

  it('should require familyName', async () => {
    const invalidFormValues = {
      ...validFormValues,
      familyName: '',
    };
    const validationError = await validateFormValues(invalidFormValues);
    expect(validationError.errors).toContain('familyNameRequired');
  });

  it('should require configurable obs and address fields', async () => {
    const config = (await getConfig('@openmrs/esm-patient-registration-app')) as unknown as RegistrationConfig;
    mockGetConfig.mockResolvedValueOnce({
      ...config,
      fieldDefinitions: [
        ...(config.fieldDefinitions ?? []),
        {
          id: 'requiredObs',
          type: 'obs',
          uuid: 'required-obs-uuid',
          validation: { required: true },
        },
        {
          id: 'requiredAddressField',
          type: 'address',
          validation: { required: true },
        },
      ],
    });

    const validationError = await validateFormValues({
      ...validFormValues,
      obs: { 'required-obs-uuid': '' },
      requiredAddressField: '',
    });

    expect(validationError.inner).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: 'obs.required-obs-uuid', message: 'fieldRequired' }),
        expect.objectContaining({ path: 'requiredAddressField', message: 'fieldRequired' }),
      ]),
    );
  });

  it('should reject names shorter than 2 characters', async () => {
    const invalidFormValues = {
      ...validFormValues,
      givenName: 'J',
    };
    const validationError = await validateFormValues(invalidFormValues);
    expect(validationError.errors).toContain('nameTooShort');
  });

  it('should reject names containing digits', async () => {
    const invalidFormValues = {
      ...validFormValues,
      familyName: 'D03',
    };
    const validationError = await validateFormValues(invalidFormValues);
    expect(validationError.errors).toContain('nameContainsInvalidCharacters');
  });

  it.each([
    ['middleName', 'R2'],
    ['familyName2', 'D03'],
    ['additionalMiddleName', 'R2'],
    ['additionalFamilyName2', 'D03'],
  ])('should reject digits in optional name field %s', async (fieldName, value) => {
    const invalidFormValues = {
      ...validFormValues,
      [fieldName]: value,
    };
    const validationError = await validateFormValues(invalidFormValues);
    expect(validationError.errors).toContain('nameContainsInvalidCharacters');
  });

  it('should reject names containing forbidden symbols', async () => {
    const invalidFormValues = {
      ...validFormValues,
      givenName: 'John@',
    };
    const validationError = await validateFormValues(invalidFormValues);
    expect(validationError.errors).toContain('nameContainsInvalidCharacters');
  });

  it('should allow names with accents, hyphens and apostrophes', async () => {
    const validNameValues = {
      ...validFormValues,
      givenName: 'José',
      familyName: "O'Brien-De la Cruz",
    };
    const validationError = await validateFormValues(validNameValues);
    expect(validationError).toBeFalsy();
  });

  it('should reject given names longer than 150 characters', async () => {
    const invalidFormValues = {
      ...validFormValues,
      givenName: 'A'.repeat(151),
    };
    const validationError = await validateFormValues(invalidFormValues);
    expect(validationError.errors).toContain('givenNameTooLong');
  });

  it('should reject family names longer than 100 characters', async () => {
    const invalidFormValues = {
      ...validFormValues,
      familyName: 'A'.repeat(101),
    };
    const validationError = await validateFormValues(invalidFormValues);
    expect(validationError.errors).toContain('familyNameTooLong');
  });

  it('should allow valid residence contact attributes', async () => {
    const validValues = {
      ...validFormValues,
      attributes: {
        [emailAttributeUuid]: 'john.doe@example.org',
        [phoneAttributeUuid]: '012345678',
        [mobilePhoneAttributeUuid]: '999888777',
      },
    };

    const validationError = await validateFormValues(validValues);

    expect(validationError).toBeFalsy();
  });

  it('should accept a nationality concept UUID and reject legacy ISO country codes', async () => {
    expect(
      await validateFormValues({
        ...validFormValues,
        attributes: { [nationalityAttributeUuid]: peruNationalityConceptUuid },
      }),
    ).toBeFalsy();

    const validationError = await validateFormValues({
      ...validFormValues,
      attributes: { [nationalityAttributeUuid]: 'PE' },
    });
    expect(validationError).toBeTruthy();
  });

  it('should allow mobile phone contact attributes with an international prefix', async () => {
    const validValues = {
      ...validFormValues,
      attributes: {
        [mobilePhoneAttributeUuid]: '+51900000000',
      },
    };

    const validationError = await validateFormValues(validValues);

    expect(validationError).toBeFalsy();
  });

  it('should reject invalid email contact attributes', async () => {
    const invalidFormValues = {
      ...validFormValues,
      attributes: {
        [emailAttributeUuid]: 'not-an-email',
      },
    };

    const validationError = await validateFormValues(invalidFormValues);

    expect(validationError.errors).toContain('invalidInput');
  });

  it('should reject scientific notation in phone attributes', async () => {
    const invalidFormValues = {
      ...validFormValues,
      attributes: {
        [phoneAttributeUuid]: 'e100',
      },
    };

    const validationError = await validateFormValues(invalidFormValues);

    expect(validationError.errors).toContain('invalidInput');
  });

  it('should reject a mobile number in the landline phone field', async () => {
    const invalidFormValues = {
      ...validFormValues,
      attributes: {
        [phoneAttributeUuid]: '999888777',
      },
    };

    const validationError = await validateFormValues(invalidFormValues);

    expect(validationError.errors).toContain('invalidInput');
  });

  it('should reject an identifier that does not match the backend format', async () => {
    const identifierTypes = [
      { fieldName: 'nationalId', format: '^[0-9]{8}$', name: 'National ID', uuid: 'national-id-uuid' },
    ];
    const invalidFormValues = {
      ...validFormValues,
      identifiers: {
        nationalId: { required: true, identifierValue: '123456789', identifierTypeUuid: 'national-id-uuid' },
      },
    };
    const validationError = await validateFormValues(invalidFormValues, identifierTypes);
    expect(validationError.errors).toContain('identifierInvalidFormat');
  });

  it('should allow an identifier that matches the backend format', async () => {
    const identifierTypes = [{ fieldName: 'nationalId', format: '^[0-9]{8}$', name: 'DNI', uuid: 'dni-uuid' }];
    const validIdentifierValues = {
      ...validFormValues,
      identifiers: {
        nationalId: { required: true, identifierValue: '12345678', identifierTypeUuid: 'dni-uuid' },
      },
    };
    const validationError = await validateFormValues(validIdentifierValues, identifierTypes);
    expect(validationError).toBeFalsy();
  });

  it('should require a value for a selected DNI even when the backend marks its type optional', async () => {
    const config = (await getConfig('@openmrs/esm-patient-registration-app')) as unknown as RegistrationConfig;
    mockGetConfig.mockResolvedValueOnce({
      ...config,
      defaultPatientIdentifierTypes: ['dni-uuid'],
    });
    const identifierTypes = [
      {
        fieldName: 'dni',
        format: '^[0-9]{8}$',
        isPrimary: false,
        name: 'DNI',
        required: false,
        uuid: 'dni-uuid',
      },
    ];
    const validationError = await validateFormValues(
      {
        ...validFormValues,
        identifiers: {
          dni: { required: false, identifierValue: '', identifierTypeUuid: 'dni-uuid' },
        },
      },
      identifierTypes,
    );

    expect(validationError.errors).toContain('identifierValueRequired');
    expect(validationError.inner).toContainEqual(
      expect.objectContaining({ path: 'identifiers.dni.identifierValue', message: 'identifierValueRequired' }),
    );
  });

  it('should accept temporary SIS affiliation instead of the default DNI', async () => {
    const config = (await getConfig('@openmrs/esm-patient-registration-app')) as unknown as RegistrationConfig;
    mockGetConfig.mockResolvedValueOnce({
      ...config,
      defaultPatientIdentifierTypes: [peruDniPatientIdentifierTypeUuid],
    });
    const identifierTypes = [
      {
        fieldName: 'afiliacionTemporalSis',
        format: '^E-[0-9]{8}$',
        isPrimary: false,
        name: 'Afiliación temporal SIS',
        required: false,
        uuid: peruTemporaryAffiliationPatientIdentifierTypeUuid,
      },
    ];

    const validationError = await validateFormValues(
      {
        ...validFormValues,
        identifiers: {
          afiliacionTemporalSis: {
            required: true,
            identifierValue: 'E-41267525',
            identifierTypeUuid: peruTemporaryAffiliationPatientIdentifierTypeUuid,
          },
        },
        attributes: {
          [insuranceTypeAttributeUuid]: sisConceptUuid,
          [insuranceCodeAttributeUuid]: '41267525',
        },
      },
      identifierTypes,
    );

    expect(validationError).toBeFalsy();
  });

  it('should enforce the Peru DNI length even when the backend format is absent', async () => {
    const identifierTypes = [{ fieldName: 'nationalId', format: '', name: 'DNI', uuid: 'dni-uuid' }];
    const invalidFormValues = {
      ...validFormValues,
      identifiers: {
        nationalId: { required: true, identifierValue: '123456789', identifierTypeUuid: 'dni-uuid' },
      },
    };
    const validationError = await validateFormValues(invalidFormValues, identifierTypes);
    expect(validationError.errors).toContain('dniIdentifierInvalid');
  });

  it('should require additionalGivenName when addNameInLocalLanguage is true', async () => {
    const invalidFormValues = {
      ...validFormValues,
      addNameInLocalLanguage: true,
      additionalGivenName: '',
    };
    const validationError = await validateFormValues(invalidFormValues);
    expect(validationError.errors).toContain('givenNameRequired');
  });

  it('should require additionalFamilyName when addNameInLocalLanguage is true', async () => {
    const invalidFormValues = {
      ...validFormValues,
      addNameInLocalLanguage: true,
      additionalFamilyName: '',
    };
    const validationError = await validateFormValues(invalidFormValues);
    expect(validationError.errors).toContain('familyNameRequired');
  });

  it('should require familyName2 when requireFamilyName2 is true', async () => {
    mockGetConfig.mockResolvedValue({
      fieldConfigurations: {
        name: { requireFamilyName2: true },
        gender: [
          { label: 'M', value: 'male' },
          { label: 'F', value: 'female' },
          { label: 'O', value: 'other' },
          { label: 'U', value: 'unknown' },
        ],
      },
    });
    const invalidFormValues = { ...validFormValues, familyName2: '' };
    const validationError = await validateFormValues(invalidFormValues);
    expect(validationError.errors).toContain('familyName2Required');
  });

  it('should not require familyName2 when requireFamilyName2 is false', async () => {
    const validWithoutFamilyName2 = { ...validFormValues, familyName2: '' };
    const validationError = await validateFormValues(validWithoutFamilyName2);
    expect(validationError).toBeFalsy();
  });

  it('should require gender', async () => {
    const invalidFormValues = {
      ...validFormValues,
      gender: '',
    };
    const validationError = await validateFormValues(invalidFormValues);
    expect(validationError.errors).toContain('genderUnspecified');
  });

  it('should allow female as a valid gender', async () => {
    const validFormValuesWithOtherGender = {
      ...validFormValues,
      gender: 'female',
    };
    const validationError = await validateFormValues(validFormValuesWithOtherGender);
    expect(validationError).toBeFalsy();
  });

  it('should allow other as a valid gender', async () => {
    const validFormValuesWithOtherGender = {
      ...validFormValues,
      gender: 'other',
    };
    const validationError = await validateFormValues(validFormValuesWithOtherGender);
    expect(validationError).toBeFalsy();
  });

  it('should allow unknown as a valid gender', async () => {
    const validFormValuesWithOtherGender = {
      ...validFormValues,
      gender: 'unknown',
    };
    const validationError = await validateFormValues(validFormValuesWithOtherGender);
    expect(validationError).toBeFalsy();
  });

  it('should throw an error when date of birth is a future date', async () => {
    const invalidFormValues = {
      ...validFormValues,
      birthdate: new Date('2100-01-01'),
    };
    const validationError = await validateFormValues(invalidFormValues);
    expect(validationError.errors).toContain('birthdayNotInTheFuture');
  });

  it('should reject impossible or non-canonical birthdates after Yup casting', async () => {
    for (const birthdate of ['2025-02-29', '2026-04-31', '2026-7-1']) {
      const validationError = await validateFormValues({ ...validFormValues, birthdate });
      expect(validationError.errors).toContain('birthdayInvalid');
    }
  });

  it('should throw an error when date of birth is more than 140 years ago', async () => {
    const invalidFormValues = {
      ...validFormValues,
      birthdate: dayjs().subtract(141, 'years').toDate(),
    };
    const validationError = await validateFormValues(invalidFormValues);
    expect(validationError.errors).toContain('birthdayNotOver140YearsAgo');
  });

  it('should use an exact calendar-day boundary for the OpenMRS 140-year limit', async () => {
    const boundaryFormValues = {
      ...validFormValues,
      birthdate: dayjs().subtract(140, 'years').startOf('day').toDate(),
    };
    const beforeBoundaryFormValues = {
      ...validFormValues,
      birthdate: dayjs().subtract(140, 'years').subtract(1, 'day').startOf('day').toDate(),
    };

    expect(await validateFormValues(boundaryFormValues)).toBeFalsy();
    expect((await validateFormValues(beforeBoundaryFormValues)).errors).toContain('birthdayNotOver140YearsAgo');
  });

  it('should throw an error when insurance accreditation date is before date of birth', async () => {
    const invalidFormValues = {
      ...validFormValues,
      birthdate: new Date(1990, 0, 1),
      attributes: {
        [insuranceAccreditationCheckedAtAttributeUuid]: '1989-12-31',
      },
    };
    const validationError = await validateFormValues(invalidFormValues);
    expect(validationError.errors).toContain('insuranceAccreditationDateBeforeBirthdate');
  });

  it('should allow insurance accreditation date on date of birth', async () => {
    const validFormValuesWithInsuranceAccreditation = {
      ...validFormValues,
      birthdate: new Date(1990, 0, 1),
      attributes: {
        [insuranceAccreditationCheckedAtAttributeUuid]: '1990-01-01',
      },
    };
    const validationError = await validateFormValues(validFormValuesWithInsuranceAccreditation);
    expect(validationError).toBeFalsy();
  });

  it('should require the affiliation code when the payer is SIS', async () => {
    // NTS 139 + FUA as declaración jurada: a SIS patient with no affiliation code
    // produces a claim that is rejected at reimbursement time.
    const invalidFormValues = {
      ...validFormValues,
      attributes: {
        [insuranceTypeAttributeUuid]: sisConceptUuid,
        [insuranceCodeAttributeUuid]: '   ',
      },
    };
    const validationError = await validateFormValues(invalidFormValues);
    expect(validationError.errors).toContain('insuranceCodeRequiredForSis');
  });

  it('should accept a SIS patient that has an affiliation code', async () => {
    const formValues = {
      ...validFormValues,
      attributes: {
        [insuranceTypeAttributeUuid]: sisConceptUuid,
        [insuranceCodeAttributeUuid]: '70123456',
      },
    };
    expect(await validateFormValues(formValues)).toBeFalsy();
  });

  it('accepts an intact hydrated SIASIS ADT attestation without renewing its timestamp', async () => {
    const checkedAt = '2026-08-24T16:30:00.123Z';
    const identifierTypes = [
      {
        fieldName: 'temporarySis',
        format: '^E-[0-9]{8}$',
        name: 'Afiliación Temporal SIS',
        uuid: peruTemporaryAffiliationPatientIdentifierTypeUuid,
      },
    ];
    const hydratedValues = {
      ...validFormValues,
      identifiers: {
        temporarySis: {
          identifierTypeUuid: peruTemporaryAffiliationPatientIdentifierTypeUuid,
          identifierValue: 'E-41267525',
          identifierUuid: 'hydrated-identifier-uuid',
          initialValue: 'E-41267525',
          required: false,
        },
      },
      attributes: {
        [insuranceTypeAttributeUuid]: sisConceptUuid,
        [insuranceCodeAttributeUuid]: 'E-41267525',
        [peruInsuranceAccreditationStatusAttributeTypeUuid]: peruInsuranceAccreditationActiveConceptUuid,
        [insuranceAccreditationCheckedAtAttributeUuid]: checkedAt,
        [peruInsuranceVerificationMethodAttributeTypeUuid]: 'siasis-adt',
      },
    };

    expect(await validateFormValues(hydratedValues, identifierTypes, hydratedValues)).toBeFalsy();
    expect(hydratedValues.attributes[insuranceAccreditationCheckedAtAttributeUuid]).toBe(checkedAt);
  });

  it.each(['manual-web', 'setisis', 'siasis-adt'])(
    'accepts hydrated or imported active E coverage with complete trusted %s evidence',
    async (method) => {
      const identifierTypes = [
        {
          fieldName: 'temporarySis',
          format: '^E-[0-9]{8}$',
          name: 'Afiliación Temporal SIS',
          uuid: peruTemporaryAffiliationPatientIdentifierTypeUuid,
        },
      ];
      const hydratedValues = {
        ...validFormValues,
        identifiers: {
          temporarySis: {
            identifierTypeUuid: peruTemporaryAffiliationPatientIdentifierTypeUuid,
            identifierValue: 'E-41267525',
            identifierUuid: 'hydrated-identifier-uuid',
            initialValue: 'E-41267525',
            required: false,
          },
        },
        attributes: {
          [insuranceTypeAttributeUuid]: sisConceptUuid,
          [insuranceCodeAttributeUuid]: 'E-41267525',
          [peruInsuranceAccreditationStatusAttributeTypeUuid]: peruInsuranceAccreditationActiveConceptUuid,
          [insuranceAccreditationCheckedAtAttributeUuid]: '2026-08-24T16:30:00.123Z',
          [peruInsuranceVerificationMethodAttributeTypeUuid]: method,
        },
      };

      expect(await validateFormValues(hydratedValues, identifierTypes)).toBeFalsy();
      expect(await validateFormValues(hydratedValues, identifierTypes, hydratedValues)).toBeFalsy();
    },
  );

  it.each([
    ['missing verification method', {}, '', 'E-41267525'],
    ['unknown verification method', {}, 'siteds', 'E-41267525'],
    [
      'missing verification timestamp',
      { [insuranceAccreditationCheckedAtAttributeUuid]: '' },
      'manual-web',
      'E-41267525',
    ],
    [
      'date-only verification timestamp',
      { [insuranceAccreditationCheckedAtAttributeUuid]: '2026-08-24' },
      'manual-web',
      'E-41267525',
    ],
    ['non-SIS payer', { [insuranceTypeAttributeUuid]: 'other-payer' }, 'manual-web', 'E-41267525'],
    ['missing typed E identifier', {}, 'manual-web', undefined],
    ['mismatched typed E identifier', {}, 'manual-web', 'E-99999999'],
    ['E code without its hyphen', { [insuranceCodeAttributeUuid]: 'E41267525' }, 'manual-web', 'E-41267525'],
    ['E code with a space', { [insuranceCodeAttributeUuid]: 'E 41267525' }, 'manual-web', 'E-41267525'],
    ['short E code', { [insuranceCodeAttributeUuid]: 'E-123' }, 'manual-web', 'E-41267525'],
  ])(
    'blocks hydrated/imported active E coverage with %s',
    async (_caseName, attributeOverrides, method, identifierValue) => {
      const identifierTypes = [
        {
          fieldName: 'temporarySis',
          format: '^E-[0-9]{8}$',
          name: 'Afiliación Temporal SIS',
          uuid: peruTemporaryAffiliationPatientIdentifierTypeUuid,
        },
      ];
      const identifiers = identifierValue
        ? {
            temporarySis: {
              identifierTypeUuid: peruTemporaryAffiliationPatientIdentifierTypeUuid,
              identifierValue,
              identifierUuid: 'hydrated-identifier-uuid',
              initialValue: identifierValue,
              required: false,
            },
          }
        : {};
      const hydratedValues = {
        ...validFormValues,
        identifiers,
        attributes: {
          [insuranceTypeAttributeUuid]: sisConceptUuid,
          [insuranceCodeAttributeUuid]: 'E-41267525',
          [peruInsuranceAccreditationStatusAttributeTypeUuid]: peruInsuranceAccreditationActiveConceptUuid,
          [insuranceAccreditationCheckedAtAttributeUuid]: '2026-08-24T16:30:00.123Z',
          [peruInsuranceVerificationMethodAttributeTypeUuid]: method,
          ...attributeOverrides,
        },
      };

      const importedValidationError = await validateFormValues(hydratedValues, identifierTypes);
      const reopenedValidationError = await validateFormValues(hydratedValues, identifierTypes, hydratedValues);
      expect(importedValidationError.errors).toContain('temporarySisSiasisBundleNeedsReview');
      expect(reopenedValidationError.errors).toContain('temporarySisSiasisBundleNeedsReview');
    },
  );

  it('does not treat a regular alphabetic insurance code beginning with E as temporary SIS', async () => {
    const formValues = {
      ...validFormValues,
      attributes: {
        [insuranceTypeAttributeUuid]: 'other-payer',
        [insuranceCodeAttributeUuid]: 'ESSALUD-12345',
        [peruInsuranceAccreditationStatusAttributeTypeUuid]: peruInsuranceAccreditationActiveConceptUuid,
      },
    };

    expect(await validateFormValues(formValues)).toBeFalsy();
  });

  it('allows a matching E code to remain SIS not-consulted without verification evidence', async () => {
    const identifierTypes = [
      {
        fieldName: 'temporarySis',
        format: '^E-[0-9]{8}$',
        name: 'Afiliación Temporal SIS',
        uuid: peruTemporaryAffiliationPatientIdentifierTypeUuid,
      },
    ];
    const formValues = {
      ...validFormValues,
      identifiers: {
        temporarySis: {
          identifierTypeUuid: peruTemporaryAffiliationPatientIdentifierTypeUuid,
          identifierValue: 'E-41267525',
          identifierUuid: 'hydrated-identifier-uuid',
          initialValue: 'E-41267525',
          required: false,
        },
      },
      attributes: {
        [insuranceTypeAttributeUuid]: sisConceptUuid,
        [insuranceCodeAttributeUuid]: 'E-41267525',
        [peruInsuranceAccreditationStatusAttributeTypeUuid]: peruInsuranceAccreditationNotConsultedConceptUuid,
        [insuranceAccreditationCheckedAtAttributeUuid]: '',
        [peruInsuranceVerificationMethodAttributeTypeUuid]: '',
      },
    };

    expect(await validateFormValues(formValues, identifierTypes, formValues)).toBeFalsy();
  });

  it.each([
    ['payer', { [insuranceTypeAttributeUuid]: 'other-payer' }],
    ['code', { [insuranceCodeAttributeUuid]: 'E-99999999' }],
    [
      'checkedAt',
      {
        [insuranceAccreditationCheckedAtAttributeUuid]: '2026-08-24T17:30:00.123Z',
      },
    ],
    [
      'status',
      {
        [peruInsuranceAccreditationStatusAttributeTypeUuid]: 'inactive-status',
      },
    ],
    ['method', { [peruInsuranceVerificationMethodAttributeTypeUuid]: 'unknown-source' }],
  ])('blocks save when a hydrated SIASIS ADT %s is mutated without reverification', async (_field, mutation) => {
    const identifierTypes = [
      {
        fieldName: 'temporarySis',
        format: '^E-[0-9]{8}$',
        name: 'Afiliación Temporal SIS',
        uuid: peruTemporaryAffiliationPatientIdentifierTypeUuid,
      },
    ];
    const hydratedValues = {
      ...validFormValues,
      identifiers: {
        temporarySis: {
          identifierTypeUuid: peruTemporaryAffiliationPatientIdentifierTypeUuid,
          identifierValue: 'E-41267525',
          identifierUuid: 'hydrated-identifier-uuid',
          initialValue: 'E-41267525',
          required: false,
        },
      },
      attributes: {
        [insuranceTypeAttributeUuid]: sisConceptUuid,
        [insuranceCodeAttributeUuid]: 'E-41267525',
        [peruInsuranceAccreditationStatusAttributeTypeUuid]: peruInsuranceAccreditationActiveConceptUuid,
        [insuranceAccreditationCheckedAtAttributeUuid]: '2026-08-24T16:30:00.123Z',
        [peruInsuranceVerificationMethodAttributeTypeUuid]: 'siasis-adt',
      },
    };
    const mutatedValues = {
      ...hydratedValues,
      attributes: { ...hydratedValues.attributes, ...mutation },
    };

    const validationError = await validateFormValues(mutatedValues, identifierTypes, hydratedValues);
    expect(validationError.errors).toContain('temporarySisSiasisBundleNeedsReview');
  });

  it.each([
    [
      'another payer',
      {
        [insuranceTypeAttributeUuid]: 'other-payer',
        [insuranceCodeAttributeUuid]: '',
        [peruInsuranceAccreditationStatusAttributeTypeUuid]: '',
        [insuranceAccreditationCheckedAtAttributeUuid]: '',
        [peruInsuranceVerificationMethodAttributeTypeUuid]: '',
      },
    ],
    [
      'clean SIS not-consulted state',
      {
        [insuranceTypeAttributeUuid]: sisConceptUuid,
        [insuranceCodeAttributeUuid]: '',
        [peruInsuranceAccreditationStatusAttributeTypeUuid]: peruInsuranceAccreditationNotConsultedConceptUuid,
        [insuranceAccreditationCheckedAtAttributeUuid]: '',
        [peruInsuranceVerificationMethodAttributeTypeUuid]: '',
      },
    ],
  ])('allows an atomic replacement of hydrated SIASIS ADT by %s', async (_caseName, replacementAttributes) => {
    const identifierTypes = [
      {
        fieldName: 'temporarySis',
        format: '^E-[0-9]{8}$',
        name: 'Afiliación Temporal SIS',
        uuid: peruTemporaryAffiliationPatientIdentifierTypeUuid,
      },
    ];
    const hydratedValues = {
      ...validFormValues,
      identifiers: {
        temporarySis: {
          identifierTypeUuid: peruTemporaryAffiliationPatientIdentifierTypeUuid,
          identifierValue: 'E-41267525',
          identifierUuid: 'hydrated-identifier-uuid',
          initialValue: 'E-41267525',
          required: false,
        },
      },
      attributes: {
        [insuranceTypeAttributeUuid]: sisConceptUuid,
        [insuranceCodeAttributeUuid]: 'E-41267525',
        [peruInsuranceAccreditationStatusAttributeTypeUuid]: peruInsuranceAccreditationActiveConceptUuid,
        [insuranceAccreditationCheckedAtAttributeUuid]: '2026-08-24T16:30:00.123Z',
        [peruInsuranceVerificationMethodAttributeTypeUuid]: 'siasis-adt',
      },
    };
    const replacementValues = { ...hydratedValues, attributes: replacementAttributes };

    expect(await validateFormValues(replacementValues, identifierTypes, hydratedValues)).toBeFalsy();
  });

  it('allows a new matching E code to remain unaccredited after a clean reset to SIS not-consulted', async () => {
    const identifierTypes = [
      {
        fieldName: 'temporarySis',
        format: '^E-[0-9]{8}$',
        name: 'Afiliación Temporal SIS',
        uuid: peruTemporaryAffiliationPatientIdentifierTypeUuid,
      },
    ];
    const hydratedValues = {
      ...validFormValues,
      identifiers: {
        temporarySis: {
          identifierTypeUuid: peruTemporaryAffiliationPatientIdentifierTypeUuid,
          identifierValue: 'E-41267525',
          identifierUuid: 'hydrated-identifier-uuid',
          initialValue: 'E-41267525',
          required: false,
        },
      },
      attributes: {
        [insuranceTypeAttributeUuid]: sisConceptUuid,
        [insuranceCodeAttributeUuid]: 'E-41267525',
        [peruInsuranceAccreditationStatusAttributeTypeUuid]: peruInsuranceAccreditationActiveConceptUuid,
        [insuranceAccreditationCheckedAtAttributeUuid]: '2026-08-24T16:30:00.123Z',
        [peruInsuranceVerificationMethodAttributeTypeUuid]: 'siasis-adt',
      },
    };
    const resetValues = {
      ...hydratedValues,
      identifiers: {
        temporarySis: { ...hydratedValues.identifiers.temporarySis, identifierValue: 'E-99999999' },
      },
      attributes: {
        [insuranceTypeAttributeUuid]: sisConceptUuid,
        [insuranceCodeAttributeUuid]: 'E-99999999',
        [peruInsuranceAccreditationStatusAttributeTypeUuid]: peruInsuranceAccreditationNotConsultedConceptUuid,
        [insuranceAccreditationCheckedAtAttributeUuid]: '',
        [peruInsuranceVerificationMethodAttributeTypeUuid]: '',
      },
    };

    expect(await validateFormValues(resetValues, identifierTypes, hydratedValues)).toBeFalsy();

    const mismatchedValues = {
      ...resetValues,
      identifiers: hydratedValues.identifiers,
    };
    const validationError = await validateFormValues(mismatchedValues, identifierTypes, hydratedValues);
    expect(validationError.errors).toContain('temporarySisSiasisBundleNeedsReview');
  });

  it.each([
    ['manual-web', peruInsuranceAccreditationActiveConceptUuid],
    ['manual-web', peruInsuranceAccreditationInactiveConceptUuid],
    ['manual-web', peruInsuranceAccreditationPendingConceptUuid],
    ['setisis', peruInsuranceAccreditationActiveConceptUuid],
    ['setisis', peruInsuranceAccreditationInactiveConceptUuid],
    ['setisis', peruInsuranceAccreditationPendingConceptUuid],
  ])('allows %s to supersede a hydrated SIASIS ADT attestation with status %s', async (method, status) => {
    const identifierTypes = [
      {
        fieldName: 'temporarySis',
        format: '^E-[0-9]{8}$',
        name: 'Afiliación Temporal SIS',
        uuid: peruTemporaryAffiliationPatientIdentifierTypeUuid,
      },
    ];
    const hydratedValues = {
      ...validFormValues,
      identifiers: {
        temporarySis: {
          identifierTypeUuid: peruTemporaryAffiliationPatientIdentifierTypeUuid,
          identifierValue: 'E-41267525',
          identifierUuid: 'hydrated-identifier-uuid',
          initialValue: 'E-41267525',
          required: false,
        },
      },
      attributes: {
        [insuranceTypeAttributeUuid]: sisConceptUuid,
        [insuranceCodeAttributeUuid]: 'E-41267525',
        [peruInsuranceAccreditationStatusAttributeTypeUuid]: peruInsuranceAccreditationActiveConceptUuid,
        [insuranceAccreditationCheckedAtAttributeUuid]: '2026-08-24T16:30:00.123Z',
        [peruInsuranceVerificationMethodAttributeTypeUuid]: 'siasis-adt',
      },
    };
    const reverifiedValues = {
      ...hydratedValues,
      attributes: {
        ...hydratedValues.attributes,
        [peruInsuranceAccreditationStatusAttributeTypeUuid]: status,
        [insuranceAccreditationCheckedAtAttributeUuid]: '2026-08-24T17:30:00.123Z',
        [peruInsuranceVerificationMethodAttributeTypeUuid]: method,
      },
    };

    expect(await validateFormValues(reverifiedValues, identifierTypes, hydratedValues)).toBeFalsy();
  });

  it('should not require an affiliation code for other payers', async () => {
    const formValues = {
      ...validFormValues,
      attributes: {
        [insuranceTypeAttributeUuid]: 'f38b048f-0000-0000-0000-000000000000',
        [insuranceCodeAttributeUuid]: '',
      },
    };
    expect(await validateFormValues(formValues)).toBeFalsy();
  });

  it('should throw an error when insurance accreditation date is in the future', async () => {
    const invalidFormValues = {
      ...validFormValues,
      attributes: {
        [insuranceAccreditationCheckedAtAttributeUuid]: dayjs().add(1, 'day').format('YYYY-MM-DD'),
      },
    };
    const validationError = await validateFormValues(invalidFormValues);
    expect(validationError.errors).toContain('dateCannotBeInFuture');
  });

  it('should require a responsible relationship when the patient is a minor', async () => {
    const invalidFormValues = {
      ...validFormValues,
      birthdate: dayjs().subtract(10, 'years').toDate(),
      relationships: [],
    };
    const validationError = await validateFormValues(invalidFormValues);
    expect(validationError.errors).toContain('responsibleRelationshipRequiredForMinor');
  });

  it('calculates majority age from the recorded calendar day without a UTC shift', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 6, 13, 12));

    try {
      expect(
        isMinorPatient({
          birthdate: '2008-07-13T00:00:00.000+0000',
          birthdateEstimated: false,
          yearsEstimated: 0,
        }),
      ).toBe(false);
      expect(
        isMinorPatient({
          birthdate: '2008-07-14T00:00:00.000+0000',
          birthdateEstimated: false,
          yearsEstimated: 0,
        }),
      ).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('should require a responsible party when the patient is unidentified', async () => {
    const invalidFormValues = {
      ...validFormValues,
      attributes: {
        'unknown-patient-attribute': 'true',
      },
      relationships: [],
    };

    const validationError = await validateFormValues(invalidFormValues);

    expect(validationError.errors).toContain('responsibleRequiredForUnidentifiedPatient');
  });

  it('should allow an unidentified patient with a responsible relationship', async () => {
    const unidentifiedWithResponsibleRelationship = {
      ...validFormValues,
      attributes: {
        'unknown-patient-attribute': 'true',
      },
      relationships: [
        {
          action: 'ADD',
          relatedPersonUuid: '11524ae7-3ef6-4ab6-aff6-804ffc58704a',
          relationshipType: '057de23f-3d9c-4314-9391-4452970739c6/bIsToA',
        },
      ],
    };

    const validationError = await validateFormValues(unidentifiedWithResponsibleRelationship);

    expect(validationError).toBeFalsy();
  });

  it('should translate the required relationship type validation error', async () => {
    const validationError = await validateFormValues({
      ...validFormValues,
      relationships: [
        {
          action: 'ADD',
          relatedPersonUuid: '11524ae7-3ef6-4ab6-aff6-804ffc58704a',
          relationshipType: '',
        },
      ],
    });

    expect(validationError.errors).toContain('relationshipTypeRequired');
    expect(validationError.errors.join(' ')).not.toContain('relationships[0].relationshipType is a required field');
  });

  it('should allow a minor patient with a responsible relationship', async () => {
    const minorWithRelationship = {
      ...validFormValues,
      birthdate: dayjs().subtract(10, 'years').toDate(),
      relationships: [
        {
          action: 'ADD',
          isCompanion: true,
          relatedPersonUuid: '11524ae7-3ef6-4ab6-aff6-804ffc58704a',
          relatedPersonAge: 30,
          relationshipType: 'e6be4def-dbc8-462a-8714-53da66903cb8/aIsToB',
        },
      ],
    };
    const validationError = await validateFormValues(minorWithRelationship);
    expect(validationError).toBeFalsy();
  });

  it('should reject more than one active father relationship', async () => {
    const invalidFormValues = {
      ...validFormValues,
      relationships: [
        {
          action: 'ADD',
          relatedPersonUuid: 'father-one-uuid',
          relation: 'Padre',
          relationshipType: '8d91a210-c2cc-11de-8d13-0010c6dffd0f/aIsToB',
        },
        {
          action: 'ADD',
          relatedPersonUuid: 'father-two-uuid',
          relation: 'Father',
          relationshipType: '8d91a210-c2cc-11de-8d13-0010c6dffd0f/aIsToB',
        },
      ],
    };

    const validationError = await validateFormValues(invalidFormValues);

    expect(validationError.errors).toContain('patientCanOnlyHaveOneFather');
  });

  it('should ignore a deleted father when enforcing the single father rule', async () => {
    const validRelationshipValues = {
      ...validFormValues,
      relationships: [
        {
          action: 'ADD',
          relatedPersonUuid: 'father-one-uuid',
          relation: 'Padre',
          relationshipType: '8d91a210-c2cc-11de-8d13-0010c6dffd0f/aIsToB',
        },
        {
          action: 'DELETE',
          relatedPersonUuid: 'father-two-uuid',
          relation: 'Padre',
          relationshipType: '8d91a210-c2cc-11de-8d13-0010c6dffd0f/aIsToB',
        },
      ],
    };

    expect(await validateFormValues(validRelationshipValues)).toBeFalsy();
  });

  it('should reject more than one active mother relationship', async () => {
    const invalidFormValues = {
      ...validFormValues,
      relationships: [
        {
          action: 'ADD',
          relatedPersonUuid: 'mother-one-uuid',
          relation: 'Madre',
          relationshipType: 'e6be4def-dbc8-462a-8714-53da66903cb8/aIsToB',
        },
        {
          action: 'ADD',
          relatedPersonUuid: 'mother-two-uuid',
          relation: 'Mother',
          relationshipType: 'e6be4def-dbc8-462a-8714-53da66903cb8/aIsToB',
        },
      ],
    };

    const validationError = await validateFormValues(invalidFormValues);

    expect(validationError.errors).toContain('patientCanOnlyHaveOneMother');
  });

  it('should ignore a deleted mother when enforcing the single mother rule', async () => {
    const validRelationshipValues = {
      ...validFormValues,
      relationships: [
        {
          action: 'ADD',
          relatedPersonUuid: 'mother-one-uuid',
          relation: 'Madre',
          relationshipType: 'e6be4def-dbc8-462a-8714-53da66903cb8/aIsToB',
        },
        {
          action: 'DELETE',
          relatedPersonUuid: 'mother-two-uuid',
          relation: 'Madre',
          relationshipType: 'e6be4def-dbc8-462a-8714-53da66903cb8/aIsToB',
        },
      ],
    };

    expect(await validateFormValues(validRelationshipValues)).toBeFalsy();
  });

  it('should reject more than one primary responsible person', async () => {
    const invalidFormValues = {
      ...validFormValues,
      relationships: [
        {
          action: 'ADD',
          isCompanion: true,
          relatedPersonUuid: 'responsible-one-uuid',
          relationshipType: 'relationship-one/aIsToB',
        },
        {
          action: 'ADD',
          isCompanion: true,
          relatedPersonUuid: 'responsible-two-uuid',
          relationshipType: 'relationship-two/aIsToB',
        },
      ],
    };

    const validationError = await validateFormValues(invalidFormValues);

    expect(validationError.errors).toContain('patientCanOnlyHaveOnePrimaryResponsible');
  });

  it('does not assume that a responsible person with unknown age is an adult', async () => {
    const minorWithUnknownResponsibleAge = {
      ...validFormValues,
      birthdate: dayjs().subtract(10, 'years').toDate(),
      relationships: [
        {
          action: 'ADD',
          isCompanion: true,
          relatedPersonUuid: '11524ae7-3ef6-4ab6-aff6-804ffc58704a',
          relationshipType: 'e6be4def-dbc8-462a-8714-53da66903cb8/aIsToB',
        },
      ],
    };

    const validationError = await validateFormValues(minorWithUnknownResponsibleAge);

    expect(validationError.errors).toContain('responsiblePersonAgeUnknown');
    expect(validationError.errors).not.toContain('responsibleRelationshipRequiredForMinor');
  });

  it('should not allow a minor patient with an underage responsible relationship', async () => {
    const minorWithUnderageResponsible = {
      ...validFormValues,
      birthdate: dayjs().subtract(10, 'years').toDate(),
      relationships: [
        {
          action: 'ADD',
          isCompanion: true,
          relatedPersonUuid: '11524ae7-3ef6-4ab6-aff6-804ffc58704a',
          relatedPersonAge: 16,
          relationshipType: guardianRelationshipType,
        },
      ],
    };

    const validationError = await validateFormValues(minorWithUnderageResponsible);

    expect(validationError.errors).toContain('responsiblePersonMustBeAdult');
    expect(validationError.errors).not.toContain('responsibleRelationshipRequiredForMinor');
  });

  it.each([
    [30, ''],
    [1, ''],
    ['', 6],
  ])('rejects a one-year-old responsible person for estimated age %s years %s months', async (years, months) => {
    const error = await validateFormValues({
      ...validFormValues,
      birthdateEstimated: true,
      yearsEstimated: years,
      monthsEstimated: months,
      relationships: [
        {
          action: 'ADD',
          isCompanion: true,
          relatedPersonUuid: 'synthetic-responsible',
          relatedPersonAge: 1,
          relationshipType: 'synthetic-relative/aIsToB',
        },
      ],
    });
    expect(error.errors).toContain('responsiblePersonMustBeAdult');
  });

  it('uses the responsible person birthdate instead of a contradictory adult age', async () => {
    const error = await validateFormValues({
      ...validFormValues,
      birthdate: dayjs().subtract(10, 'years').toDate(),
      relationships: [
        {
          action: 'ADD',
          isCompanion: true,
          relatedPersonUuid: 'synthetic-responsible',
          relatedPersonAge: 35,
          relatedPersonBirthdate: dayjs().subtract(1, 'year').format('YYYY-MM-DD'),
          relationshipType: 'synthetic-relative/aIsToB',
        },
      ],
    });
    expect(error.errors).toContain('responsiblePersonMustBeAdult');
  });

  it('should not allow a minor patient with a pending underage responsible person', async () => {
    const minorWithPendingUnderageResponsible = {
      ...validFormValues,
      birthdate: dayjs().subtract(10, 'years').toDate(),
      relationships: [
        {
          action: 'ADD',
          isCompanion: true,
          relatedPersonUuid: '',
          relationshipType: guardianRelationshipType,
          newPerson: {
            givenName: 'Luis',
            middleName: '',
            familyName: 'Quispe',
            familyName2: '',
            gender: 'male',
            estimatedAge: '16',
            phone: '',
            address: '',
            relationshipType: guardianRelationshipType,
          },
        },
      ],
    };

    const validationError = await validateFormValues(minorWithPendingUnderageResponsible);

    expect(validationError.errors).toContain('responsiblePersonMustBeAdult');
    expect(validationError.errors).not.toContain('responsibleRelationshipRequiredForMinor');
  });

  it.each([
    ['mother', motherRelationshipType, 16, true],
    ['mother', motherRelationshipType, 9, false],
    ['father', '8d91a210-c2cc-11de-8d13-0010c6dffd0f/aIsToB', 17, true],
    ['child', 'e6be4def-dbc8-462a-8714-53da66903cb8/bIsToA', 16, false],
  ])('accepts adolescent parents as responsible: %s (%s) aged %s', async (_link, relationshipType, age, isValid) => {
    const error = await validateFormValues({
      ...validFormValues,
      birthdate: dayjs().subtract(1, 'month').toDate(),
      relationships: [
        {
          action: 'ADD',
          isCompanion: true,
          relatedPersonUuid: 'synthetic-parent',
          relatedPersonAge: age,
          relationshipType,
        },
      ],
    });

    expect(error?.errors ?? []).toEqual(isValid ? [] : ['responsiblePersonMustBeAdult']);
  });

  it.each([
    ['adult', 30],
    ['minor', 10],
  ])('does not ask for a relative when nobody or an authority brought an unidentified %s', async (_group, age) => {
    const values = {
      ...validFormValues,
      birthdate: dayjs().subtract(age, 'years').toDate(),
      relationships: [],
    };
    const unidentified = { 'unknown-patient-attribute': 'true' };

    for (const informant of Object.values(impersonalInformantConceptUuids)) {
      const attributes = { ...unidentified, [admissionInformantAttributeTypeUuid]: informant };
      expect(await validateFormValues({ ...values, attributes })).toBeFalsy();
    }

    const attributes = { ...unidentified, [admissionInformantAttributeTypeUuid]: 'family-concept' };
    expect((await validateFormValues({ ...values, attributes })).errors).toContain(
      'responsibleRequiredForUnidentifiedPatient',
    );
  });

  it('still asks for the responsible of a minor whose name is known, whoever brought them', async () => {
    const error = await validateFormValues({
      ...validFormValues,
      attributes: { [admissionInformantAttributeTypeUuid]: impersonalInformantConceptUuids.police },
      birthdate: dayjs().subtract(10, 'years').toDate(),
      relationships: [],
    });

    expect(error.errors).toContain('responsibleRelationshipRequiredForMinor');
  });

  it('should not allow a minor patient with a non-responsible relationship only', async () => {
    const minorWithNonResponsibleRelationship = {
      ...validFormValues,
      birthdate: dayjs().subtract(10, 'years').toDate(),
      relationships: [
        {
          action: 'ADD',
          relatedPersonUuid: '11524ae7-3ef6-4ab6-aff6-804ffc58704a',
          relationshipType: 'e6be4def-dbc8-462a-8714-53da66903cb8/bIsToA',
        },
      ],
    };
    const validationError = await validateFormValues(minorWithNonResponsibleRelationship);
    expect(validationError.errors).toContain('responsibleRelationshipRequiredForMinor');
  });

  it('should not treat a family link as responsible until it is marked as primary', async () => {
    const minorWithUnmarkedMother = {
      ...validFormValues,
      birthdate: dayjs().subtract(10, 'years').toDate(),
      relationships: [
        {
          action: 'ADD',
          relatedPersonUuid: 'mother-person-uuid',
          relationshipType: 'e6be4def-dbc8-462a-8714-53da66903cb8/aIsToB',
        },
      ],
    };

    const validationError = await validateFormValues(minorWithUnmarkedMother);

    expect(validationError.errors).toContain('responsibleRelationshipRequiredForMinor');
  });

  it('accepts any adult family link explicitly marked as the primary responsible person', async () => {
    const minorWithResponsibleGrandparent = {
      ...validFormValues,
      birthdate: dayjs().subtract(10, 'years').toDate(),
      relationships: [
        {
          action: 'ADD',
          isCompanion: true,
          relatedPersonUuid: 'grandparent-person-uuid',
          relatedPersonAge: 65,
          relationshipType: 'grandparent-relationship/aIsToB',
        },
      ],
    };

    expect(await validateFormValues(minorWithResponsibleGrandparent)).toBeFalsy();
  });

  it('should require a responsible relationship when the estimated age is under 18', async () => {
    const invalidFormValues = {
      ...validFormValues,
      birthdate: '',
      birthdateEstimated: true,
      yearsEstimated: 17,
      relationships: [],
    };
    const validationError = await validateFormValues(invalidFormValues);
    expect(validationError.errors).toContain('responsibleRelationshipRequiredForMinor');
  });

  it('should require yearsEstimated when birthdateEstimated is true', async () => {
    const invalidFormValues = {
      ...validFormValues,
      birthdateEstimated: true,
    };
    const validationError = await validateFormValues(invalidFormValues);
    expect(validationError.errors).toContain('yearsEstimateRequired');
  });

  it('treats months-only age as a minor and requires a responsible relationship', async () => {
    const values = {
      ...validFormValues,
      birthdate: new Date(),
      birthdateEstimated: true,
      yearsEstimated: '' as const,
      monthsEstimated: 6,
    };
    expect(isMinorPatient(values)).toBe(true);
    const error = await validateFormValues(values);
    expect(error.errors).toContain('responsibleRelationshipRequiredForMinor');
    expect(error.errors).not.toContain('yearsEstimateRequired');
    expect(error.errors).not.toContain('estimatedAgeOverMaximum');
  });

  it('should throw an error when monthEstimated is negative', async () => {
    const invalidFormValues = {
      ...validFormValues,
      birthdateEstimated: true,
      yearsEstimated: 0,
      monthsEstimated: -1,
    };
    const validationError = await validateFormValues(invalidFormValues);
    expect(validationError.errors).toContain('negativeMonths');
  });

  it('requires estimated age months to be a whole value between 0 and 11', async () => {
    const tooManyMonths = await validateFormValues({
      ...validFormValues,
      birthdateEstimated: true,
      yearsEstimated: 20,
      monthsEstimated: 12,
    });
    const fractionalMonths = await validateFormValues({
      ...validFormValues,
      birthdateEstimated: true,
      yearsEstimated: 20,
      monthsEstimated: 1.5,
    });

    expect(tooManyMonths.errors).toContain('estimatedMonthsInvalid');
    expect(fractionalMonths.errors).toContain('estimatedMonthsInvalid');
  });

  it('should throw an error when yearsEstimated is more than 140', async () => {
    const invalidFormValues = {
      ...validFormValues,
      birthdateEstimated: true,
      yearsEstimated: 141,
    };
    const validationError = await validateFormValues(invalidFormValues);
    expect(validationError.errors).toContain('nonsensicalYears');
  });

  it('should require estimated years and months to be whole numbers', async () => {
    const decimalYearsError = await validateFormValues({
      ...validFormValues,
      birthdateEstimated: true,
      yearsEstimated: 12.5,
      monthsEstimated: 0,
    });
    const decimalMonthsError = await validateFormValues({
      ...validFormValues,
      birthdateEstimated: true,
      yearsEstimated: 12,
      monthsEstimated: 1.5,
    });

    expect(decimalYearsError.errors).toContain('estimatedYearsMustBeInteger');
    expect(decimalMonthsError.errors).toContain('estimatedMonthsInvalid');
  });

  it('should reject exponent and signed notation in estimated age fields', async () => {
    for (const yearsEstimated of ['1e2', '+12']) {
      const validationError = await validateFormValues({
        ...validFormValues,
        birthdateEstimated: true,
        yearsEstimated,
        monthsEstimated: 0,
      });
      expect(validationError.errors).toContain('estimatedAgeInvalid');
    }

    for (const monthsEstimated of ['1e1', '+1']) {
      const validationError = await validateFormValues({
        ...validFormValues,
        birthdateEstimated: true,
        yearsEstimated: 12,
        monthsEstimated,
      });
      expect(validationError.errors).toContain('estimatedMonthsInvalid');
    }
  });

  it('should keep the estimated month remainder and total age inside the OpenMRS limit', async () => {
    const twelveMonthsError = await validateFormValues({
      ...validFormValues,
      birthdateEstimated: true,
      yearsEstimated: 12,
      monthsEstimated: 12,
    });
    const overMaximumError = await validateFormValues({
      ...validFormValues,
      birthdateEstimated: true,
      yearsEstimated: 140,
      monthsEstimated: 1,
    });
    const boundaryResult = await validateFormValues({
      ...validFormValues,
      birthdateEstimated: true,
      yearsEstimated: 140,
      monthsEstimated: 0,
    });

    expect(twelveMonthsError.errors).toContain('estimatedMonthsInvalid');
    expect(overMaximumError.errors).toContain('estimatedAgeOverMaximum');
    expect(boundaryResult).toBeFalsy();
  });

  it('should throw an error when deathDate is in future', async () => {
    const invalidFormValues = {
      ...validFormValues,
      deathDate: new Date('2100-01-01'),
    };
    const validationError = await validateFormValues(invalidFormValues);
    expect(validationError.errors).toContain('deathDateInFuture');
  });

  it('allows birth and death on the same calendar day', async () => {
    await expect(
      getValidationSchema(
        (await getConfig('@openmrs/esm-patient-registration-app')) as unknown as RegistrationConfig,
      ).validate({
        ...validFormValues,
        birthdate: new Date('1990-01-01T00:00:00'),
        isDead: true,
        deathDate: new Date('1990-01-01T00:00:00'),
        deathTime: '01:00',
        deathTimeFormat: 'AM',
        deathCause: 'cause-concept-uuid',
      }),
    ).resolves.toBeDefined();
  });
});
