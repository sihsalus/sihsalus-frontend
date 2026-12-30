import { buildDyakuPatient, buildLocalPatient, testConfig } from '../../test-utils/dyaku-fixtures';

import {
  compareDemographics,
  type DemographicField,
  type Demographics,
  getMissingToRegister,
  readLocalDemographics,
  readMinsaDemographics,
  splitGivenNames,
} from './demographics';
import type { LocalPatient } from './dyaku-patients.types';

const secondSurnameUrl = 'http://hl7.org/fhir/StructureDefinition/humanname-mothers-family';

const surnames = (family: string, secondSurname?: string) => {
  const { familyName, familyName2 } = readMinsaDemographics(
    buildDyakuPatient({
      name: [
        {
          family,
          _family: secondSurname ? { extension: [{ url: secondSurnameUrl, valueString: secondSurname }] } : undefined,
          given: ['ANA'],
        },
      ],
    }),
  );
  return [familyName, familyName2];
};

const getDifferences = (minsa: Partial<Demographics>, person: Partial<LocalPatient['person']> = {}) => {
  const base = readMinsaDemographics(buildDyakuPatient());
  return compareDemographics({ ...base, ...minsa }, readLocalDemographics(buildLocalPatient(person), testConfig))
    .filter(({ isDifferent }) => isDifferent)
    .map(({ field }) => field);
};

describe('reading a MINSA record', () => {
  it('reads both surnames of the official profile', () => {
    expect(readMinsaDemographics(buildDyakuPatient())).toEqual({
      familyName: 'QUISPE',
      familyName2: 'MAMANI',
      givenNames: 'ANA LUCIA',
      gender: 'F',
      birthdate: '1990-01-01',
      phone: '',
      email: '',
    });
  });

  it.each([
    ['QUISPE', 'MAMANI', ['QUISPE', 'MAMANI']],
    ['QUISPE MAMANI', 'MAMANI', ['QUISPE', 'MAMANI']],
    ['QUISPE MAMANI', undefined, ['QUISPE', 'MAMANI']],
    ['MAMANI', 'MAMANI', ['MAMANI', 'MAMANI']],
    ['DE LA CRUZ', 'CRUZ', ['DE LA CRUZ', 'CRUZ']],
    ['DE LA CRUZ CRUZ', 'CRUZ', ['DE LA CRUZ', 'CRUZ']],
    ['SANTA CRUZ', undefined, ['SANTA CRUZ', '']],
    ['DE LA CRUZ QUISPE', undefined, ['DE LA CRUZ QUISPE', '']],
    ['QUISPE', undefined, ['QUISPE', '']],
  ])('splits "%s" with second surname "%s"', (family, secondSurname, expected) => {
    expect(surnames(family, secondSurname)).toEqual(expected);
  });

  it('prefers the official name over any other', () => {
    const { givenNames } = readMinsaDemographics(
      buildDyakuPatient({
        name: [
          { use: 'nickname', given: ['ANITA'] },
          { use: 'official', family: 'QUISPE', given: ['ANA'] },
        ],
      }),
    );
    expect(givenNames).toBe('ANA');
  });

  it.each(['2020-02-30', '2020', '0000-01-01', 'ayer'])('leaves out the unusable date %s', (birthDate) => {
    expect(readMinsaDemographics(buildDyakuPatient({ birthDate })).birthdate).toBe('');
  });

  it('treats an unknown sex as no data, so it never replaces a known one', () => {
    expect(readMinsaDemographics(buildDyakuPatient({ gender: 'unknown' })).gender).toBe('');
    expect(readMinsaDemographics(buildDyakuPatient({ gender: undefined })).gender).toBe('');
  });

  it('skips blank contact values', () => {
    const { phone, email } = readMinsaDemographics(
      buildDyakuPatient({
        telecom: [
          { system: 'phone', value: ' ' },
          { system: 'phone', value: '987654321' },
          { system: 'email', value: 'ana@example.test' },
        ],
      }),
    );
    expect([phone, email]).toEqual(['987654321', 'ana@example.test']);
  });
});

describe('comparing with the local record', () => {
  it('ignores capitals, accents and how the names are split', () => {
    expect(getDifferences({})).toEqual([]);
  });

  it('does not confuse ñ with n', () => {
    expect(getDifferences({ familyName2: 'MAMAÑI' })).toEqual(['familyName2']);
  });

  it('accepts both surnames together when the local record has them apart', () => {
    expect(
      getDifferences(
        { familyName: 'DE LA CRUZ QUISPE', familyName2: '' },
        { preferredName: { uuid: 'n', givenName: 'Ana Lucía', familyName: 'De la Cruz', familyName2: 'Quispe' } },
      ),
    ).toEqual([]);
  });

  it('never reports as different what MINSA does not have', () => {
    expect(getDifferences({ familyName2: '', gender: '', birthdate: '', phone: '', email: '' })).toEqual([]);
  });

  it('compares the phone without the country code or separators', () => {
    const attributes = [{ value: '987 654 321', attributeType: { uuid: 'phone-uuid' } }];
    expect(getDifferences({ phone: '+51 987654321' }, { attributes })).toEqual([]);
    expect(getDifferences({ phone: '987654322' }, { attributes })).toEqual(['phone']);
  });

  it('reports what differs and what the local record lacks', () => {
    expect(
      getDifferences({ email: 'ana@example.test' }, { gender: 'U', birthdate: '1990-10-01T00:00:00.000' }),
    ).toEqual(['gender', 'birthdate', 'email'] satisfies Array<DemographicField>);
  });
});

it('lists what is missing to register a patient', () => {
  const minsa = readMinsaDemographics(buildDyakuPatient({ name: [{ family: 'QUISPE' }], birthDate: '1990' }));
  expect(getMissingToRegister(minsa)).toEqual(['givenNames', 'birthdate']);
});

it.each([
  ['ANA', { givenName: 'ANA', middleName: '' }],
  ['MARIA DEL CARMEN', { givenName: 'MARIA', middleName: 'DEL CARMEN' }],
])('splits the given names "%s" as the registration form does', (givenNames, expected) => {
  expect(splitGivenNames(givenNames)).toEqual(expected);
});
