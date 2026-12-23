import {
  buildEmergencyResponsiblePerson,
  describeEmergencyResponsiblePerson,
  splitFullName,
} from './emergency-responsible-person';

describe('splitFullName', () => {
  it.each([
    ['Rosa', { givenName: 'Rosa' }],
    ['Rosa Quispe', { givenName: 'Rosa', familyName: 'Quispe' }],
    ['  Rosa   Quispe Rojas ', { givenName: 'Rosa', familyName: 'Quispe', familyName2: 'Rojas' }],
    ['María del Carmen Ríos Díaz', { givenName: 'María del Carmen', familyName: 'Ríos', familyName2: 'Díaz' }],
    ['Juan de la Cruz Pérez', { givenName: 'Juan', familyName: 'de la Cruz', familyName2: 'Pérez' }],
  ])('splits "%s"', (fullName, expected) => {
    expect(splitFullName(fullName)).toEqual(expected);
  });
});

describe('buildEmergencyResponsiblePerson', () => {
  it('links the mother with her own relationship and sex', () => {
    expect(
      buildEmergencyResponsiblePerson({ companionAge: '40', companionName: 'Rosa Quispe', responsibleType: 'mother' }),
    ).toEqual({
      person: {
        names: [{ givenName: 'Rosa', familyName: 'Quispe', preferred: true }],
        gender: 'F',
        birthdate: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
        birthdateEstimated: true,
      },
      relationshipTypeUuid: 'e6be4def-dbc8-462a-8714-53da66903cb8',
    });
  });

  it('links anyone else as the companion, without inventing the sex or the age', () => {
    const companion = {
      person: {
        names: [{ givenName: 'PNP', familyName: 'Comisaría', familyName2: 'Napo', preferred: true }],
        gender: 'U',
      },
      relationshipTypeUuid: '3501ac02-0fb0-4ced-8a3e-f578f0ff5276',
    };

    expect(buildEmergencyResponsiblePerson({ companionName: 'PNP Comisaría Napo', responsibleType: 'police' })).toEqual(
      companion,
    );
    expect(buildEmergencyResponsiblePerson({ companionName: 'PNP Comisaría Napo' })).toEqual(companion);
  });

  it('registers nobody when the patient arrived alone or no name was given', () => {
    expect(buildEmergencyResponsiblePerson({ companionName: 'Rosa Quispe', responsibleType: 'none' })).toBeNull();
    expect(buildEmergencyResponsiblePerson({ companionName: '', responsibleType: 'mother' })).toBeNull();
  });
});

it('describes the responsible person for the visit notes', () => {
  expect(
    describeEmergencyResponsiblePerson({
      companionAge: '40',
      companionName: 'Rosa Quispe',
      responsibleType: 'guardian',
    }),
  ).toBe('Responsable: Rosa Quispe, Apoderado o tutor legal, 40 años');
});
