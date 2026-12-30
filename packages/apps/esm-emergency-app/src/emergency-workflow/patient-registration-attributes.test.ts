import { getDefaultsFromConfigSchema } from '@openmrs/esm-framework';

import { type Config, configSchema } from '../config-schema';
import { communicationConditions, responsibleTypes } from './emergency-intake-concepts';
import { buildEmergencyPatientAttributes } from './patient-registration-attributes';
import type { QuickRegistrationFormData } from './patient-search-registration.validation';

const config = (getDefaultsFromConfigSchema(configSchema) as Config).patientRegistration;
const peruConceptUuid = 'e0370dea-d480-4721-a438-97a77d6c3349';

const knownPatient: QuickRegistrationFormData = {
  givenName: 'Ada',
  familyName: 'Lovelace',
  gender: 'F',
  arrivalDateTime: '2026-07-13T10:30',
  communicationCondition: 'communicates',
  identificationStatus: 'confirmed',
  isUnknown: false,
};

describe('buildEmergencyPatientAttributes', () => {
  it.each([
    ['pending', 'bdb57e2a-d8fd-4e2b-8622-1ba60dcd3024'],
    ['partial', '37ea79cb-9ae7-4297-8e56-8c374561c73c'],
    ['confirmed', '9e42f0f1-d989-4604-902e-8a33f474f01e'],
    ['merged', '8e9518a2-828d-4e50-a110-d964b63e51e2'],
  ] as const)('stores the %s identification status as its concept UUID', (identificationStatus, conceptUuid) => {
    const attributes = buildEmergencyPatientAttributes({ ...knownPatient, identificationStatus }, config);

    expect(attributes).toContainEqual({
      attributeType: config.identificationStatusAttributeTypeUuid,
      value: conceptUuid,
    });
    expect(attributes.some((attribute) => attribute.value === identificationStatus)).toBe(false);
  });

  it('places the nationality concept UUID in the final person attributes payload', () => {
    const attributes = buildEmergencyPatientAttributes(
      { ...knownPatient, nationality: peruConceptUuid },
      config,
      new Set([peruConceptUuid]),
    );

    expect(attributes).toContainEqual({
      attributeType: config.nationalityAttributeTypeUuid,
      value: peruConceptUuid,
    });
    expect(attributes.some((attribute) => attribute.value === 'PE')).toBe(false);
  });

  it('never puts nationality in an unidentified patient payload', () => {
    const attributes = buildEmergencyPatientAttributes(
      { ...knownPatient, isUnknown: true, nationality: peruConceptUuid },
      config,
      new Set([peruConceptUuid]),
    );

    expect(attributes.some((attribute) => attribute.attributeType === config.nationalityAttributeTypeUuid)).toBe(false);
  });

  it('marks an unidentified patient only with the attributes that sihsalus-content defines', () => {
    const attributes = buildEmergencyPatientAttributes(
      {
        ...knownPatient,
        communicationCondition: 'unconscious',
        companionAge: '40',
        companionName: 'Rosa Quispe',
        identificationStatus: 'pending',
        isUnknown: true,
        responsibleType: 'mother',
      },
      config,
    );

    expect(attributes).toEqual([
      { attributeType: 'ee0fb3c8-0432-4035-97c1-e2315d347310', value: '4e494787-86c2-4de6-8c4d-06431f2c4150' },
      { attributeType: '787f1ea9-1792-45e5-9076-699b1a0638cb', value: 'bdb57e2a-d8fd-4e2b-8622-1ba60dcd3024' },
      { attributeType: '0f2f2f40-c978-491f-8931-8febaafeec84', value: '65aa5c3c-8f5c-48d9-b5fb-b2f2b360a887' },
    ]);
  });

  it('stores every communication condition and type of responsible person as a concept', () => {
    for (const { value, conceptUuid } of communicationConditions) {
      expect(
        buildEmergencyPatientAttributes({ ...knownPatient, communicationCondition: value }, config),
      ).toContainEqual({ attributeType: config.communicationConditionAttributeTypeUuid, value: conceptUuid });
    }
    for (const { value, conceptUuid } of responsibleTypes) {
      expect(buildEmergencyPatientAttributes({ ...knownPatient, responsibleType: value }, config)).toContainEqual({
        attributeType: config.responsibleTypeAttributeTypeUuid,
        value: conceptUuid,
      });
    }
  });

  it('refuses a UUID that is not a member of the loaded nationality catalog', () => {
    expect(() =>
      buildEmergencyPatientAttributes({ ...knownPatient, nationality: peruConceptUuid }, config, new Set()),
    ).toThrow(/no pertenece al catálogo/u);
  });
});
