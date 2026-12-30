import type { FormValues } from '../patient-registration.types';
import { getPatientNameSearchUrl, isPossibleDuplicate, type PatientNameSearchResult } from './possible-duplicates';

const typedPatient = {
  givenName: 'José Luis',
  familyName: 'Quispe',
  familyName2: 'Mamani',
  birthdate: new Date(2019, 4, 14),
  birthdateEstimated: false,
} as FormValues;

function buildResult(person: PatientNameSearchResult['person']): PatientNameSearchResult {
  return {
    uuid: 'registered-patient',
    person: {
      birthdate: '2019-05-14T00:00:00.000-0500',
      preferredName: { givenName: 'JOSE', familyName: 'quispe', familyName2: 'Mamani' },
      ...person,
    },
  };
}

describe('getPatientNameSearchUrl', () => {
  it('searches by the first name and the first surname', () => {
    expect(getPatientNameSearchUrl(typedPatient)).toContain(`/patient?q=${encodeURIComponent('José Quispe')}&`);
  });

  it.each([
    { givenName: 'J', familyName: 'Quispe' },
    { givenName: 'José', familyName: ' ' },
    { givenName: undefined, familyName: undefined },
  ])('waits until there is a name to look for (%o)', (names) => {
    expect(getPatientNameSearchUrl(names)).toBeNull();
  });
});

describe('isPossibleDuplicate', () => {
  it('ignores accents, capital letters and other given names', () => {
    expect(isPossibleDuplicate(buildResult({}), typedPatient)).toBe(true);
  });

  it.each([
    ['one part of the birth date mistyped', { birthdate: '2019-05-04' }, true],
    ['another birth date', { birthdate: '2015-08-04' }, false],
    ['an estimated age close to it', { birthdate: '2020-07-01', birthdateEstimated: true }, true],
    ['an estimated age far from it', { birthdate: '2010-07-01', birthdateEstimated: true }, false],
    ['no birth date and the same second surname', { birthdate: undefined }, true],
    [
      'no birth date and another second surname',
      { birthdate: undefined, preferredName: { givenName: 'José', familyName: 'Quispe', familyName2: 'Rojas' } },
      false,
    ],
    ['another surname', { preferredName: { givenName: 'José', familyName: 'Quisca' } }, false],
    ['another first name', { preferredName: { givenName: 'Luis', familyName: 'Quispe' } }, false],
  ])('compares a patient with %s', (_case, person, expected) => {
    expect(isPossibleDuplicate(buildResult(person), typedPatient)).toBe(expected);
  });

  it('does not compare second surnames that are not known', () => {
    const result = buildResult({ birthdate: undefined, preferredName: { givenName: 'José', familyName: 'Quispe' } });

    expect(isPossibleDuplicate(result, { ...typedPatient, familyName2: '' })).toBe(false);
  });
});
