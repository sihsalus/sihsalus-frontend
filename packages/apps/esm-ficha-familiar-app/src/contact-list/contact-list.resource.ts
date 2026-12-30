import type { ConfigObject } from '../config-schema';
import { type NewRelationship, type PersonAttribute, saveRelationship } from '../relationships/relationship.resources';
import type { Enrollment, HTSEncounter } from '../types';

export const BOOLEAN_YES = 'f7e458ef-8dea-4e53-b429-81664cbeda49';
export const BOOLEAN_NO = '17455a61-ab7d-4bfb-a8d2-68f75a10d5f0';
export const IPV_OUTCOME_POSITIVE = 'b4454bf6-5e67-4235-9507-6875d784656d';
export const IPV_OUTCOME_NEGATIVE = '707bd07e-7d27-4571-ad92-ec419af1a0f4';

export type HivStatus = 'Negative' | 'Positive' | 'Unknown';

const positiveResults = ['positive', 'hiv positive', 'positivo', 'vih positivo'];
const negativeResults = ['negative', 'hiv negative', 'negativo', 'vih negativo'];

/** What the clinical record says. A screening without its result does not say that somebody is negative. */
export const getHivStatusBasedOnEnrollmentAndHTSEncounters = (
  encounters: Array<HTSEncounter>,
  enrollment: Enrollment | null,
): HivStatus => {
  const results = encounters.flatMap(({ obs }) => obs.map(({ value }) => value?.display?.toLowerCase()));

  if (enrollment || results.some((result) => positiveResults.includes(result))) {
    return 'Positive';
  }
  return results.some((result) => negativeResults.includes(result)) ? 'Negative' : 'Unknown';
};

/** One violent answer is enough. Nobody can say that there is no violence until every question is answered. */
export function getViolenceOutcome(answers: ReadonlyArray<string>) {
  if (answers.includes(BOOLEAN_YES)) {
    return IPV_OUTCOME_POSITIVE;
  }
  return answers.every((answer) => answer === BOOLEAN_NO) ? IPV_OUTCOME_NEGATIVE : undefined;
}

export interface NewContact extends NewRelationship {
  baselineStatus?: string;
  dataConsent: boolean;
  ipvOutcome?: string;
  livingWithClient?: string;
  preferedPNSAproach?: string;
}

/**
 * Saves the contact with its relationship.
 *
 * @param attributeTypes What the server can keep about a person. It refuses the whole contact when something else is sent.
 */
export const saveContact = (
  { baselineStatus, dataConsent, ipvOutcome, livingWithClient, preferedPNSAproach, ...relationship }: NewContact,
  config: ConfigObject,
  attributeTypes: ReadonlySet<string>,
) => {
  const types = config.contactPersonAttributesUuid;
  const attributes: Array<PersonAttribute> = [
    { attributeType: types.baselineHIVStatus, value: baselineStatus },
    { attributeType: types.contactCreated, value: relationship.mode === 'create' ? BOOLEAN_YES : '' },
    { attributeType: types.preferedPnsAproach, value: preferedPNSAproach },
    { attributeType: types.livingWithContact, value: livingWithClient },
    { attributeType: types.contactipvOutcome, value: ipvOutcome },
    // Consent to keep these data (Ley 29733)
    { attributeType: types.dataConsent, value: dataConsent ? BOOLEAN_YES : BOOLEAN_NO },
  ];

  return saveRelationship(
    relationship,
    config,
    attributes.filter(({ attributeType, value }) => value && attributeTypes.has(attributeType)),
  );
};
