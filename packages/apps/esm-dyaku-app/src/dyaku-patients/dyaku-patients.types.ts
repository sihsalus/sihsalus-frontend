export interface DyakuPatient {
  resourceType: 'Patient';
  id: string;
  meta?: {
    lastUpdated?: string;
    profile?: string[];
  };
  active?: boolean;
  identifier?: Array<{
    system?: string;
    type?: {
      coding?: Array<{
        system?: string;
        code?: string;
        display?: string;
      }>;
    };
    value?: string;
  }>;
  name?: Array<{
    use?: string;
    family?: string;
    _family?: {
      extension?: Array<{ url?: string; valueString?: string }>;
    };
    given?: string[];
  }>;
  telecom?: Array<{
    system?: string;
    value?: string;
  }>;
  gender?: 'male' | 'female' | 'other' | 'unknown';
  birthDate?: string;
}

/** Parts of a name that the server replaces together, even when only one of them changes. */
export const namePartKeys = [
  'uuid',
  'prefix',
  'givenName',
  'middleName',
  'familyNamePrefix',
  'familyName',
  'familyName2',
  'familyNameSuffix',
  'degree',
] as const;

export type LocalName = Partial<Record<(typeof namePartKeys)[number], string | null>>;

export interface LocalPatient {
  uuid: string;
  voided: boolean;
  identifiers: Array<{
    identifier: string;
    voided: boolean;
    identifierType: { uuid: string };
  }>;
  person: {
    gender?: string | null;
    birthdate?: string | null;
    preferredName: LocalName;
    attributes: Array<{
      value: unknown;
      attributeType: { uuid: string };
    }>;
  };
}
