import { Type } from '@openmrs/esm-framework';

/** Same encounter type and concepts used by the referral sheet in Consulta Externa (form CE-REF-001). */
export const configSchema = {
  referralEncounterTypeUuid: {
    _type: Type.UUID,
    _description: 'Encounter type of institutional referrals and their counter-referral',
    _default: '16bec8b6-4a2d-4cf9-8e66-9bb6e1c5d1da',
  },
  concepts: {
    type: {
      _type: Type.ConceptUuid,
      _description: 'Referral priority: emergency, urgent or elective',
      _default: 'f0000170-0000-4000-8000-000000000170',
    },
    reason: {
      _type: Type.ConceptUuid,
      _description: 'Reason for the referral',
      _default: 'f0000203-0000-4000-8000-000000000203',
    },
    destination: {
      _type: Type.ConceptUuid,
      _description: 'Destination facility, stored as "RENIPRESS code | name"',
      _default: '6a1e18c1-8874-45fe-92dd-26758d5d6ba7',
    },
    specialty: {
      _type: Type.ConceptUuid,
      _description: 'Destination specialty',
      _default: 'fd1a48d5-f1cf-42b7-9b8c-141c9817f7a3',
    },
    otherSpecialty: {
      _type: Type.ConceptUuid,
      _description: 'Destination specialty outside the catalog',
      _default: '0344ee24-397e-47cb-8cb5-e5546b4da8db',
    },
    counterReferralResponse: {
      _type: Type.ConceptUuid,
      _description: 'Counter-referral response from the destination facility',
      _default: 'f0000174-0000-4000-8000-000000000174',
    },
    counterReferralCondition: {
      _type: Type.ConceptUuid,
      _description: 'Condition of the patient on return',
      _default: 'f0000175-0000-4000-8000-000000000175',
    },
    improved: {
      _type: Type.ConceptUuid,
      _description: 'Return condition: improved',
      _default: 'f0000176-0000-4000-8000-000000000176',
    },
    unchanged: {
      _type: Type.ConceptUuid,
      _description: 'Return condition: unchanged',
      _default: 'f0000177-0000-4000-8000-000000000177',
    },
    worsened: {
      _type: Type.ConceptUuid,
      _description: 'Return condition: worsened',
      _default: 'f0000178-0000-4000-8000-000000000178',
    },
    deceased: {
      _type: Type.ConceptUuid,
      _description: 'Return condition: deceased',
      _default: 'f0000179-0000-4000-8000-000000000179',
    },
  },
};

export interface ReferralsConfig {
  referralEncounterTypeUuid: string;
  concepts: Record<keyof (typeof configSchema)['concepts'], string>;
}
