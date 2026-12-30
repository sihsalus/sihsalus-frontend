import type { Config } from '../config-schema';
import { getCommunicationConditionConceptUuid, getResponsibleType } from './emergency-intake-concepts';
import { buildNationalityAttribute } from './patient-nationality';
import type { QuickRegistrationFormData } from './patient-search-registration.validation';

export type PersonAttributeValue = string | { uuid: string };

export interface PersonAttributePayload {
  attributeType: string;
  value: PersonAttributeValue;
}

function addOptionalAttribute(
  attributes: Array<PersonAttributePayload>,
  attributeTypeUuid: string | null | undefined,
  value: PersonAttributeValue | undefined,
) {
  if (attributeTypeUuid && value) {
    attributes.push({ attributeType: attributeTypeUuid, value });
  }
}

function getIdentificationStatusAttributeValue(
  config: Pick<Config['patientRegistration'], 'identificationStatusConcepts'>,
  identificationStatus: string,
) {
  const statusConceptUuid = {
    pending: config.identificationStatusConcepts.pendingUuid,
    partial: config.identificationStatusConcepts.partialUuid,
    confirmed: config.identificationStatusConcepts.confirmedUuid,
    merged: config.identificationStatusConcepts.mergedUuid,
  }[identificationStatus];

  return statusConceptUuid ?? identificationStatus;
}

export function buildEmergencyPatientAttributes(
  data: QuickRegistrationFormData,
  config: Config['patientRegistration'],
  allowedNationalityConceptUuids?: ReadonlySet<string>,
): Array<PersonAttributePayload> {
  const attributes: Array<PersonAttributePayload> = [];

  if (data.insuranceType) {
    attributes.push({
      attributeType: config.insuranceTypeAttributeTypeUuid,
      value: data.insuranceType,
    });
  }

  const nationalityAttribute = buildNationalityAttribute({
    allowedConceptUuids: allowedNationalityConceptUuids,
    attributeTypeUuid: config.nationalityAttributeTypeUuid,
    isUnknown: Boolean(data.isUnknown),
    nationality: data.nationality,
  });
  if (nationalityAttribute) {
    attributes.push(nationalityAttribute);
  }

  if (data.insuranceCode) {
    attributes.push({
      attributeType: config.insuranceCodeAttributeTypeUuid,
      value: data.insuranceCode,
    });
  }
  addOptionalAttribute(
    attributes,
    config.communicationConditionAttributeTypeUuid,
    getCommunicationConditionConceptUuid(data.communicationCondition),
  );
  addOptionalAttribute(
    attributes,
    config.identificationStatusAttributeTypeUuid,
    data.identificationStatus ? getIdentificationStatusAttributeValue(config, data.identificationStatus) : undefined,
  );
  addOptionalAttribute(
    attributes,
    config.responsibleTypeAttributeTypeUuid,
    getResponsibleType(data.responsibleType)?.conceptUuid,
  );

  return attributes;
}
