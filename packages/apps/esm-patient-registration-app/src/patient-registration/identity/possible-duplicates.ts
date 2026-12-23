import { restBaseUrl } from '@openmrs/esm-framework';
import { type CalendarDateParts, parsePatientBirthdate } from '@openmrs/esm-utils';

import { normalizeSearchValue } from '../field/id/identifier-utils';
import type { FormValues } from '../patient-registration.types';
import { getPatientBirthdateParts } from '../validation/patient-registration-validation';

export interface PatientNameSearchResult {
  uuid: string;
  identifiers?: Array<{ identifier?: string; identifierType?: { uuid?: string } }>;
  person?: {
    display?: string;
    birthdate?: string;
    birthdateEstimated?: boolean;
    preferredName?: { givenName?: string; familyName?: string; familyName2?: string };
  };
}

type SearchedPatient = Pick<
  FormValues,
  'givenName' | 'familyName' | 'familyName2' | 'birthdate' | 'birthdateEstimated'
>;

const maxResults = 10;
const maxEstimatedYearsApart = 2;

function getFirstName(givenName?: string) {
  return givenName?.trim().split(/\s+/)[0] ?? '';
}

/** Search by first name and first surname, the two parts of a name that change least between records. */
export function getPatientNameSearchUrl({ givenName, familyName }: Pick<FormValues, 'givenName' | 'familyName'>) {
  const firstName = getFirstName(givenName);
  const surname = familyName?.trim() ?? '';

  if (firstName.length < 2 || surname.length < 2) {
    return null;
  }

  const representation =
    'custom:(uuid,identifiers:(identifier,identifierType:(uuid)),' +
    'person:(display,birthdate,birthdateEstimated,preferredName:(givenName,familyName,familyName2)))';

  return `${restBaseUrl}/patient?q=${encodeURIComponent(`${firstName} ${surname}`)}&v=${representation}&limit=${maxResults}`;
}

function areSimilarBirthdates(first: CalendarDateParts, second: CalendarDateParts, isEstimated: boolean) {
  if (isEstimated) {
    return Math.abs(first.year - second.year) <= maxEstimatedYearsApart;
  }

  // Two equal parts out of three still recognize a date with one part mistyped.
  return (
    [first.year === second.year, first.month === second.month, first.day === second.day].filter(Boolean).length > 1
  );
}

/** Same first name and surname, and also a similar birth date or, while it is unknown, the same second surname. */
export function isPossibleDuplicate({ person }: PatientNameSearchResult, patient: SearchedPatient) {
  const name = person?.preferredName;
  const isSameText = (first?: string, second?: string) =>
    !!first?.trim() && normalizeSearchValue(first) === normalizeSearchValue(second);

  if (
    !isSameText(getFirstName(name?.givenName), getFirstName(patient.givenName)) ||
    !isSameText(name?.familyName, patient.familyName)
  ) {
    return false;
  }

  const personBirthdate = person?.birthdate ? parsePatientBirthdate(person.birthdate) : null;
  const patientBirthdate = patient.birthdate ? getPatientBirthdateParts(patient.birthdate) : null;

  return personBirthdate && patientBirthdate
    ? areSimilarBirthdates(
        personBirthdate,
        patientBirthdate,
        !!person?.birthdateEstimated || !!patient.birthdateEstimated,
      )
    : isSameText(name?.familyName2, patient.familyName2);
}
