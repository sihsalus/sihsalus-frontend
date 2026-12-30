import type { Mock } from 'vitest';

import { type ConfigObject, configSchema } from '../src/config-schema';
import type { DyakuPatient, LocalPatient } from '../src/dyaku-patients/dyaku-patients.types';

/** The shared mock of `openmrsFetch`, with the options that these tests inspect. */
export type OpenmrsFetchMock = Mock<
  (
    url: string,
    options?: { method?: string; body?: { identifiers?: Array<unknown>; person?: unknown } },
  ) => Promise<unknown>
>;

/** Synthetic data: none of these numbers or names belongs to a real person. */
export const testDni = '00000001';

export const testConfig: ConfigObject = {
  dyaku: {
    ...configSchema.dyaku._default,
    fhirBaseUrl: 'https://fhir.test',
    identifierSourceUuid: 'src-uuid',
    dniIdentifierTypeUuid: 'dni-uuid',
    hscIdentifierTypeUuid: 'hsc-uuid',
    defaultLocationUuid: 'loc-uuid',
    emailAttributeTypeUuid: 'email-uuid',
    phoneAttributeTypeUuid: 'phone-uuid',
  },
};

export function buildDyakuPatient(changes: Partial<DyakuPatient> = {}): DyakuPatient {
  return {
    resourceType: 'Patient',
    id: 'synthetic-1',
    identifier: [{ system: 'urn:oid:2.16.840.1.113883.3.9143.2.1.5', value: testDni }],
    name: [
      {
        use: 'official',
        family: 'QUISPE',
        _family: {
          extension: [
            { url: 'http://hl7.org/fhir/StructureDefinition/humanname-mothers-family', valueString: 'MAMANI' },
          ],
        },
        given: ['ANA', 'LUCIA'],
      },
    ],
    gender: 'female',
    birthDate: '1990-01-01',
    ...changes,
  };
}

export function buildLocalPatient(
  person: Partial<LocalPatient['person']> = {},
  changes: Partial<LocalPatient> = {},
): LocalPatient {
  return {
    uuid: 'local-uuid',
    voided: false,
    identifiers: [
      { identifier: 'HC-1', identifierType: { uuid: 'hsc-uuid' }, voided: false },
      { identifier: testDni, identifierType: { uuid: 'dni-uuid' }, voided: false },
    ],
    person: {
      gender: 'F',
      birthdate: '1990-01-01T00:00:00.000-0500',
      preferredName: {
        uuid: 'name-uuid',
        prefix: null,
        givenName: 'Ana',
        middleName: 'Lucía',
        familyNamePrefix: null,
        familyName: 'Quispe',
        familyName2: 'Mamani',
        familyNameSuffix: null,
        degree: null,
      },
      attributes: [],
      ...person,
    },
    ...changes,
  };
}
