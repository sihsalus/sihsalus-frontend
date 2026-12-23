import type { ConfigObject } from '../config-schema';

import type { DyakuPatient, LocalPatient } from './dyaku-patients.types';

export const demographicFields = [
  'familyName',
  'familyName2',
  'givenNames',
  'gender',
  'birthdate',
  'phone',
  'email',
] as const;

export type DemographicField = (typeof demographicFields)[number];

/** An empty string means that the record does not have the value. */
export type Demographics = Record<DemographicField, string>;

export interface DemographicComparison {
  field: DemographicField;
  minsa: string;
  local: string;
  /** MINSA has a value that the local record lacks or holds differently. */
  isDifferent: boolean;
}

const requiredToRegister: ReadonlyArray<DemographicField> = ['familyName', 'givenNames', 'gender', 'birthdate'];

/** The PacientePe profile carries the second surname in this extension of `name.family`. */
const secondSurnameExtension = 'http://hl7.org/fhir/StructureDefinition/humanname-mothers-family';

// "DE LA CRUZ" and "CRUZ" are two surnames, not one that includes the other.
const endsWithSurnameParticle = /(?:^|\s)(?:de|del|la|las|los|san|santa|y)$/i;

function clean(value: unknown): string {
  return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
}

/** RENIEC writes names in capitals and often without accents; that alone is not a difference. */
function isSameText(first: string, second: string): boolean {
  return first.localeCompare(second, 'es', { sensitivity: 'base' }) === 0;
}

function getPhoneDigits(phone: string): string {
  return phone.replace(/\D/g, '').replace(/^(?:00)?51(?=9\d{8}$)/, '');
}

function isFullDate(value: string): boolean {
  const date = new Date(`${value}T00:00:00Z`);
  return (
    /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value) &&
    !value.startsWith('0000') &&
    Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

/** `family` may bring both surnames together, while OpenMRS keeps each one in its own field. */
function splitSurnames(family: string, secondSurname: string): Pick<Demographics, 'familyName' | 'familyName2'> {
  if (!secondSurname) {
    const words = family.split(' ');
    return words.length === 2 && !endsWithSurnameParticle.test(words[0])
      ? { familyName: words[0], familyName2: words[1] }
      : { familyName: family, familyName2: '' };
  }

  const ending = ` ${secondSurname}`;
  const firstSurname = isSameText(family.slice(-ending.length), ending) ? family.slice(0, -ending.length) : family;
  return {
    familyName: endsWithSurnameParticle.test(firstSurname) ? family : firstSurname,
    familyName2: secondSurname,
  };
}

/** Values that MINSA does not have, or that are not usable, stay empty so they never replace local data. */
export function readMinsaDemographics(patient: DyakuPatient): Demographics {
  const name = patient.name?.find(({ use }) => use === 'official') ?? patient.name?.[0];
  const secondSurname = clean(name?._family?.extension?.find(({ url }) => url === secondSurnameExtension)?.valueString);
  const birthdate = clean(patient.birthDate);
  const getContact = (contactSystem: string) =>
    clean(patient.telecom?.find(({ system, value }) => system === contactSystem && clean(value))?.value);

  return {
    ...splitSurnames(clean(name?.family), secondSurname),
    givenNames: clean(name?.given?.join(' ')),
    gender: { male: 'M', female: 'F', other: 'O', unknown: '' }[patient.gender ?? 'unknown'],
    birthdate: isFullDate(birthdate) ? birthdate : '',
    phone: getContact('phone'),
    email: getContact('email'),
  };
}

export function readLocalDemographics({ person }: LocalPatient, config: ConfigObject): Demographics {
  const { preferredName, attributes } = person;
  const getAttribute = (attributeTypeUuid: string) =>
    clean(attributes.find(({ attributeType }) => attributeType.uuid === attributeTypeUuid)?.value);

  return {
    familyName: clean(preferredName.familyName),
    familyName2: clean(preferredName.familyName2),
    givenNames: clean(`${preferredName.givenName ?? ''} ${preferredName.middleName ?? ''}`),
    gender: person.gender === 'U' ? '' : clean(person.gender),
    birthdate: clean(person.birthdate).slice(0, 10),
    phone: getAttribute(config.dyaku.phoneAttributeTypeUuid),
    email: getAttribute(config.dyaku.emailAttributeTypeUuid),
  };
}

export function compareDemographics(minsa: Demographics, local: Demographics): Array<DemographicComparison> {
  const hasSurnamesTogether =
    !minsa.familyName2 && isSameText(minsa.familyName, clean(`${local.familyName} ${local.familyName2}`));
  const aligned = hasSurnamesTogether
    ? { ...minsa, familyName: local.familyName, familyName2: local.familyName2 }
    : minsa;

  return demographicFields.map((field) => {
    const isSame =
      field === 'phone'
        ? getPhoneDigits(aligned.phone) === getPhoneDigits(local.phone)
        : isSameText(aligned[field], local[field]);
    return { field, minsa: aligned[field], local: local[field], isDifferent: aligned[field] !== '' && !isSame };
  });
}

export function getMissingToRegister(demographics: Demographics): Array<DemographicField> {
  return requiredToRegister.filter((field) => !demographics[field]);
}

/** Same split as the registration form and the Excel import: first name, then the rest. */
export function splitGivenNames(givenNames: string): { givenName: string; middleName: string } {
  const [givenName = '', ...others] = givenNames.split(' ');
  return { givenName, middleName: others.join(' ') };
}
