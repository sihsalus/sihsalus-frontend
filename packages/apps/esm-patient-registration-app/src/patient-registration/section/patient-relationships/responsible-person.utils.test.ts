import {
  documentTypeConceptUuids,
  personDocumentNumberAttributeTypeUuid,
  personDocumentTypeAttributeTypeUuid,
} from '../../identity/identity-documents';
import {
  buildResponsiblePersonPayload,
  getRelativeName,
  getResponsiblePersonDisplayName,
  hasResponsiblePersonFormErrors,
  type ResponsiblePersonFormValues,
  validateResponsiblePersonForm,
} from './responsible-person.utils';

const validResponsiblePerson: ResponsiblePersonFormValues = {
  givenName: 'María',
  middleName: '',
  familyName: 'De la Cruz',
  familyName2: 'Quispe',
  gender: 'female',
  birthdateEstimated: true,
  estimatedAge: '35',
  phone: '',
  mobilePhone: '',
  address: {},
  relationshipType: '057de23f-3d9c-4314-9391-4452970739c6/aIsToB',
};

describe('responsible person utilities', () => {
  it('builds an OpenMRS Person payload without creating a Patient identifier', () => {
    const payload = buildResponsiblePersonPayload(validResponsiblePerson);
    const today = new Date();
    const expectedBirthdate = `${today.getFullYear() - 35}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

    expect(payload).toEqual({
      names: [
        {
          givenName: 'María',
          middleName: undefined,
          familyName: 'De la Cruz',
          familyName2: 'Quispe',
          preferred: true,
        },
      ],
      gender: 'F',
      birthdate: expectedBirthdate,
      birthdateEstimated: true,
    });
    expect(payload).not.toHaveProperty('identifiers');
  });

  it('adds optional landline, mobile phone, and structured address to the OpenMRS Person payload', () => {
    const payload = buildResponsiblePersonPayload(
      {
        ...validResponsiblePerson,
        phone: '066123456',
        mobilePhone: '+51987654321',
        address: {
          country: 'PERU',
          address1: 'LORETO',
          stateProvince: 'MAYNAS',
          countyDistrict: 'NAPO',
          cityVillage: 'SANTA CLOTILDE',
          address4: 'Av. Peru 123',
        },
      },
      {
        phoneAttributeTypeUuid: 'phone-attribute-uuid',
        mobilePhoneAttributeTypeUuid: 'mobile-phone-attribute-uuid',
      },
    );

    expect(payload).toMatchObject({
      attributes: [
        { attributeType: 'phone-attribute-uuid', value: '066123456' },
        { attributeType: 'mobile-phone-attribute-uuid', value: '+51987654321' },
      ],
      addresses: [
        {
          country: 'PERU',
          address1: 'LORETO',
          stateProvince: 'MAYNAS',
          countyDistrict: 'NAPO',
          cityVillage: 'SANTA CLOTILDE',
          address4: 'Av. Peru 123',
          preferred: true,
        },
      ],
    });
    expect(payload).not.toHaveProperty('identifiers');
  });

  it('requires approximate age when the date of birth is unknown', () => {
    const errors = validateResponsiblePersonForm({
      ...validResponsiblePerson,
      middleName: '',
      familyName2: '',
      estimatedAge: '',
    });

    expect(errors.estimatedAge).toBe('responsibleEstimatedAgeRequired');
  });

  it('requires the second family name like the main patient form', () => {
    const errors = validateResponsiblePersonForm({
      ...validResponsiblePerson,
      familyName2: '',
    });

    expect(errors.familyName2).toBe('familyName2Required');
  });

  it('accepts and preserves a known date of birth without an approximate age', () => {
    const values: ResponsiblePersonFormValues = {
      ...validResponsiblePerson,
      birthdate: new Date(1990, 4, 14),
      birthdateEstimated: false,
      estimatedAge: '',
    };

    expect(hasResponsiblePersonFormErrors(validateResponsiblePersonForm(values))).toBe(false);
    expect(buildResponsiblePersonPayload(values)).toMatchObject({
      birthdate: '1990-05-14',
      birthdateEstimated: false,
    });
  });

  it('rejects digits and symbols in person names', () => {
    const errors = validateResponsiblePersonForm({
      ...validResponsiblePerson,
      givenName: 'María2',
      familyName: 'Quispe@',
    });

    expect(errors.givenName).toBe('nameContainsInvalidCharacters');
    expect(errors.familyName).toBe('nameContainsInvalidCharacters');
  });

  it('rejects responsible person names that exceed patient name limits', () => {
    const errors = validateResponsiblePersonForm({
      ...validResponsiblePerson,
      givenName: 'A'.repeat(151),
      middleName: 'B'.repeat(151),
      familyName: 'C'.repeat(101),
      familyName2: 'D'.repeat(101),
    });

    expect(errors.givenName).toBe('givenNameTooLong');
    expect(errors.middleName).toBe('givenNameTooLong');
    expect(errors.familyName).toBe('familyNameTooLong');
    expect(errors.familyName2).toBe('familyNameTooLong');
  });

  it('requires relationship type before creating a responsible person', () => {
    const errors = validateResponsiblePersonForm({
      ...validResponsiblePerson,
      relationshipType: '',
    });

    expect(errors.relationshipType).toBe('relationshipTypeRequired');
  });

  it('rejects invalid approximate ages', () => {
    expect(validateResponsiblePersonForm({ ...validResponsiblePerson, estimatedAge: 'e100' }).estimatedAge).toBe(
      'estimatedAgeInvalid',
    );
    expect(validateResponsiblePersonForm({ ...validResponsiblePerson, estimatedAge: '141' }).estimatedAge).toBe(
      'estimatedAgeInvalid',
    );
    expect(
      validateResponsiblePersonForm({ ...validResponsiblePerson, estimatedAge: '140' }).estimatedAge,
    ).toBeUndefined();
  });

  it('rejects invalid responsible person phone numbers', () => {
    expect(validateResponsiblePersonForm({ ...validResponsiblePerson, phone: 'e100' }).phone).toBe('phoneInvalid');
    expect(validateResponsiblePersonForm({ ...validResponsiblePerson, phone: '+51066123456' }).phone).toBe(
      'phoneInvalid',
    );
    expect(
      validateResponsiblePersonForm({ ...validResponsiblePerson, mobilePhone: '+51987654321' }).mobilePhone,
    ).toBeUndefined();
    expect(validateResponsiblePersonForm({ ...validResponsiblePerson, mobilePhone: '066123456' }).mobilePhone).toBe(
      'mobilePhoneInvalid',
    );
  });

  it.each([
    [18, '', 'responsibleEstimatedAgeRequired'],
    [18, '17', 'responsiblePersonMustBeAdult'],
    [18, '18', undefined],
    [10, '9', 'responsibleParentAgeTooLow'],
    [10, '16', undefined],
  ])('checks the youngest age accepted for the family link: %s for "%s"', (minimumAge, estimatedAge, expectedError) => {
    expect(
      validateResponsiblePersonForm({ ...validResponsiblePerson, estimatedAge }, { minimumAge }).estimatedAge,
    ).toBe(expectedError);
  });

  it('checks the youngest age against the birth date too', () => {
    const birthdate = `${new Date().getFullYear() - 15}-01-01`;
    const values = { ...validResponsiblePerson, birthdate, birthdateEstimated: false };

    expect(validateResponsiblePersonForm(values, { minimumAge: 18 }).birthdate).toBe('responsiblePersonMustBeAdult');
    expect(validateResponsiblePersonForm(values, { minimumAge: 10 }).birthdate).toBeUndefined();
  });

  it.each([
    ['is missing', { documentTypeConceptUuid: documentTypeConceptUuids.dni }, 'responsibleDocumentRequired'],
    [
      'is incomplete',
      { documentTypeConceptUuid: documentTypeConceptUuids.dni, documentNumber: '4567' },
      'dniIdentifierInvalid',
    ],
    ['is complete', { documentTypeConceptUuid: documentTypeConceptUuids.dni, documentNumber: '45678912' }, undefined],
    ['does not exist', { documentTypeConceptUuid: documentTypeConceptUuids.undocumented }, undefined],
  ])('requires the document of who answers for a minor when it %s', (_case, document, expectedError) => {
    expect(
      validateResponsiblePersonForm({ ...validResponsiblePerson, ...document }, { requireDocument: true })
        .documentNumber,
    ).toBe(expectedError);
  });

  it('tells apart the document of the patient', () => {
    const values = {
      ...validResponsiblePerson,
      documentTypeConceptUuid: documentTypeConceptUuids.dni,
      documentNumber: '45678912',
    };

    expect(validateResponsiblePersonForm(values, { usesPatientDocument: true }).documentNumber).toBe(
      'responsibleDocumentIsFromPatient',
    );
  });

  it('checks an optional document only when it was written', () => {
    const values = { ...validResponsiblePerson, documentTypeConceptUuid: documentTypeConceptUuids.dni };

    expect(validateResponsiblePersonForm(values).documentNumber).toBeUndefined();
    expect(validateResponsiblePersonForm({ ...values, documentNumber: '4567' }).documentNumber).toBe(
      'dniIdentifierInvalid',
    );
  });

  it.each([
    [
      'with its number',
      { documentTypeConceptUuid: documentTypeConceptUuids.dni, documentNumber: '45678912' },
      [
        { attributeType: personDocumentTypeAttributeTypeUuid, value: documentTypeConceptUuids.dni },
        { attributeType: personDocumentNumberAttributeTypeUuid, value: '45678912' },
      ],
    ],
    [
      'as undocumented, without a number left from another type',
      { documentTypeConceptUuid: documentTypeConceptUuids.undocumented, documentNumber: '45678912' },
      [{ attributeType: personDocumentTypeAttributeTypeUuid, value: documentTypeConceptUuids.undocumented }],
    ],
    ['only when it is known', { documentTypeConceptUuid: documentTypeConceptUuids.dni, documentNumber: '' }, undefined],
  ])('saves the document of the person %s', (_case, document, expectedAttributes) => {
    expect(buildResponsiblePersonPayload({ ...validResponsiblePerson, ...document }).attributes).toEqual(
      expectedAttributes,
    );
  });

  it('names a relative the same way before and after saving them', () => {
    const relationship = { action: 'ADD' as const, relatedPersonUuid: '', relationshipType: 'synthetic/aIsToB' };

    expect(getRelativeName({ ...relationship, newPerson: validResponsiblePerson })).toBe('María de la Cruz Quispe');
    expect(getRelativeName({ ...relationship, relatedPersonName: 'ROSA QUISPE' })).toBe('Rosa Quispe');
    expect(getRelativeName(relationship)).toBe('');
  });

  it('formats the display name for the created person', () => {
    expect(getResponsiblePersonDisplayName(validResponsiblePerson)).toBe('María De la Cruz Quispe');
  });
});
