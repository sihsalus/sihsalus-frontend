import { type OpenmrsResource } from '@openmrs/esm-framework';

export interface FHIRAllergyResponse {
  entry: Array<{
    resource: FHIRAllergy;
  }>;
  id: string;
  meta: {
    lastUpdated: string;
  };
  resourceType: string;
  total: number;
  type: string;
}

export interface RestAllergyResponse {
  results?: Array<RestAllergy>;
  links?: Array<{ rel: string; uri: string }>;
  totalCount?: number;
}

export interface RestAllergy {
  uuid?: string;
  display?: string;
  allergen?: {
    allergenType?: AllergenType;
    codedAllergen?: {
      uuid?: string;
      display?: string;
    };
    nonCodedAllergen?: string | null;
  };
  severity?: {
    uuid?: string;
    display?: string;
  };
  comment?: string | null;
  reactions?: Array<{
    reaction?: {
      uuid?: string;
      display?: string;
    };
    reactionNonCoded?: string | null;
  }>;
  auditInfo?: {
    creator?: {
      display?: string;
    };
    dateCreated?: string;
    changedBy?: {
      display?: string;
    };
    dateChanged?: string;
  };
}

export interface FHIRAllergy {
  category: Array<string>;
  clinicalStatus: {
    coding: Array<CodingData>;
    text: string;
  };
  code: {
    coding: Array<CodingData>;
    text: string;
  };
  criticality: string;
  id: string;
  meta?: {
    lastUpdated: string;
  };
  note?: [
    {
      text: string;
    },
  ];
  patient: {
    display: string;
    identifier: {
      id: string;
      system: string;
      use: string;
      value: string;
    };
    reference: string;
    type: string;
  };
  reaction: Array<AllergicReaction>;
  recordedDate: string;
  recorder: {
    display: string;
    reference: string;
    type: string;
  };
  resourceType: string;
  text: {
    div: string;
    status: string;
  };
  type: string;
}

export interface ExtensionData {
  extension: [];
  url: string;
}

export interface AllergicReaction {
  manifestation: Array<{
    coding: CodingData;
    text: string;
  }>;
  severity: ReactionSeverity;
  substance: {
    coding: Array<CodingData>;
    text: string;
  };
}

export const REACTION_SEVERITY = {
  MILD: 'mild',
  MODERATE: 'moderate',
  SEVERE: 'severe',
} as const;

export type ReactionSeverity = (typeof REACTION_SEVERITY)[keyof typeof REACTION_SEVERITY];

export interface CodingData {
  code: string;
  display: string;
  extension?: Array<ExtensionData>;
  system?: string;
}

export const ALLERGEN_TYPES = {
  DRUG: 'DRUG',
  FOOD: 'FOOD',
  ENVIRONMENT: 'ENVIRONMENT',
  OTHER: 'OTHER',
} as const;

export type AllergenType = (typeof ALLERGEN_TYPES)[keyof typeof ALLERGEN_TYPES];

export interface PatientAllergyPayload {
  allergenType: AllergenType;
  codedAllergenUuid: string;
  severityUuid: string;
  comment?: string;
  reactionUuids: Array<OpenmrsResource>;
}

export type Allergy = {
  id: string;
  clinicalStatus: string;
  criticality: string;
  display: string;
  recordedDate: string;
  recordedBy: string;
  recorderType: string;
  note: string;
  reactionToSubstance: string;
  reactionManifestations: Array<string>;
  reactionSeverity?: ReactionSeverity;
  lastUpdated: string;
};

/**
 * What the record says about the allergies of a patient. With "unknown" nobody has asked yet, which is
 * not the same as "noneKnown": someone asked and confirmed that there are none.
 */
export type AllergyStatus = 'unknown' | 'noneKnown' | 'listed';

export type UseAllergies = {
  allergies: Array<Allergy>;
  /** Not available while loading or when the request fails. */
  status?: AllergyStatus;
  error: Error | null;
  isLoading: boolean;
  isValidating: boolean;
  mutate: () => void;
};
