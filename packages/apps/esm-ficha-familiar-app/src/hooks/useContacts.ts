import { type FetchResponse, openmrsFetch, restBaseUrl, useConfig } from '@openmrs/esm-framework';
import { useMemo } from 'react';
import useSWR from 'swr';

import type { ConfigObject } from '../config-schema';
import { BOOLEAN_YES } from '../contact-list/contact-list.resource';
import type { Contact, Person, Relationship } from '../types';

function getAttributes({ attributes }: Person, { contactPersonAttributesUuid: types }: ConfigObject) {
  const find = (type: string) => attributes?.find(({ attributeType }) => attributeType.uuid === type);
  const getText = (type: string) => find(type)?.display || null;
  const consent = find(types.dataConsent)?.value;

  return {
    baselineHIVStatus: getText(types.baselineHIVStatus),
    contact: getText(types.telephone),
    dataConsent: consent ? (typeof consent === 'string' ? consent : consent.uuid) === BOOLEAN_YES : null,
    ipvOutcome: getText(types.contactipvOutcome),
    livingWithClient: getText(types.livingWithContact),
    personContactCreated: getText(types.contactCreated),
    pnsAproach: getText(types.preferedPnsAproach),
  };
}

function getContact(patientUuid: string, relationship: Relationship, config: ConfigObject): Contact {
  const { endDate, personA, personB, relationshipType, startDate, uuid } = relationship;
  const isPatientA = patientUuid === personA.uuid;
  const person = isPatientA ? personB : personA;

  return {
    ...getAttributes(person, config),
    uuid,
    age: person.age,
    consanguinityDegree: relationshipType.weight ?? 0,
    dead: person.dead,
    endDate,
    gender: person.gender,
    isPatient: Boolean(person.isPatient),
    name: person.display,
    // Only a real Patient uuid may be used against patient endpoints; a plain Person
    // has no clinical record and its uuid must not be treated as a patient's.
    patientUuid: person.isPatient ? person.uuid : null,
    relationshipType: isPatientA ? relationshipType.bIsToA : relationshipType.aIsToB,
    relativeUuid: person.uuid,
    startDate,
  };
}

const person = '(uuid,age,display,dead,gender,isPatient,attributes:(uuid,display,value,attributeType:(uuid)))';

const useContacts = (patientUuid: string) => {
  // `isPatient` distinguishes a Patient (clinical record) from a plain Person, and the
  // relationship type `weight` carries the consanguinity degree — both verified as
  // supported by the REST custom representation on the SIHSALUS backend.
  const url = `${restBaseUrl}/relationship?v=custom:(uuid,startDate,endDate,personA:${person},personB:${person},relationshipType:(uuid,aIsToB,bIsToA,weight))&person=${patientUuid}`;
  const config = useConfig<ConfigObject>();
  const { data, error, isValidating, mutate } = useSWR<FetchResponse<{ results: Array<Relationship> }>, Error>(
    url,
    openmrsFetch,
  );
  const results = data?.data?.results;
  const contacts = useMemo(
    () =>
      results
        ?.filter(({ relationshipType }) => config.pnsRelationships.some(({ uuid }) => uuid === relationshipType.uuid))
        .map((relationship) => getContact(patientUuid, relationship, config)),
    [config, patientUuid, results],
  );

  return { contacts, error, isLoading: isValidating, refresh: mutate };
};

export default useContacts;
