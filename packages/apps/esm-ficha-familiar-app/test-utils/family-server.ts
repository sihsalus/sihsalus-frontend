import {
  type FetchResponse,
  getDefaultsFromConfigSchema,
  openmrsFetch,
  useConfig,
  useOpenmrsFetchAll,
} from '@openmrs/esm-framework';
import { screen, within } from '@testing-library/react';
import useSWR from 'swr';
import { vi } from 'vitest';

import { type ConfigObject, configSchema } from '../src/config-schema';

type Body = Record<string, unknown>;

interface SyntheticPerson {
  age?: number;
  attributes?: Array<unknown>;
  birthdate?: string | null;
  dead?: boolean;
  display: string;
  gender?: string;
  isPatient?: boolean;
  uuid: string;
}

interface SyntheticRelationship {
  endDate?: string | null;
  personA: SyntheticPerson;
  personB: SyntheticPerson;
  startDate?: string | null;
  type: keyof typeof kinds;
  uuid: string;
}

/** The kinds of relationship of sihsalus-content that the tests need, with their uuids and names in English. */
const kinds = {
  father: { uuid: '8d91a210-c2cc-11de-8d13-0010c6dffd0f', aIsToB: 'Father', bIsToA: 'Child', weight: 1 },
  guardian: { uuid: '057de23f-3d9c-4314-9391-4452970739c6', aIsToB: 'Guardian', bIsToA: 'Ward', weight: 0 },
  mother: { uuid: 'e6be4def-dbc8-462a-8714-53da66903cb8', aIsToB: 'Mother', bIsToA: 'Child', weight: 1 },
  other: { uuid: 'a2b5c9f8-0d2a-4bdf-8d9b-6f3b2d1e5a2f', aIsToB: 'Other', bIsToA: 'Other', weight: 0 },
  partner: { uuid: 'c964be38-ffda-45ec-ab8c-2dcdfafdd1a8', aIsToB: 'Partner', bIsToA: 'Partner', weight: 0 },
  sibling: { uuid: '8d91a01c-c2cc-11de-8d13-0010c6dffd0f', aIsToB: 'Sibling', bIsToA: 'Sibling', weight: 2 },
};

export const typeUuids = Object.fromEntries(Object.entries(kinds).map(([name, { uuid }]) => [name, uuid])) as Record<
  keyof typeof kinds,
  string
>;

export const patient: SyntheticPerson = {
  uuid: 'patient',
  age: 34,
  display: 'Carlos Paz',
  gender: 'M',
  isPatient: true,
};
export const mother: SyntheticPerson = {
  uuid: 'mother',
  age: 61,
  birthdate: '1965-03-05',
  display: 'Maria Lopez',
  gender: 'F',
  isPatient: true,
};
export const sister: SyntheticPerson = { uuid: 'sister', age: 40, display: 'Rosa Paz', gender: 'F', isPatient: false };

export const attributeTypes = configSchema.contactPersonAttributesUuid._default;

interface FamilyRecord {
  /** What the server can keep about a person. */
  attributeTypes: Array<string>;
  relationships: Array<SyntheticRelationship>;
  /** The results of the HIV screenings of anybody. */
  screenings: Array<unknown>;
}

function useWholeAnswer(url: string) {
  const { data, error, isLoading, mutate } = useSWR<FetchResponse<{ results: Array<unknown> }>>(url, openmrsFetch);
  return { data: data?.data.results, error, hasMore: false, isLoading, mutate };
}

/** Answers what OpenMRS does about the people who are related to a patient. */
export function startFamilyServer(changes: Partial<FamilyRecord> = {}) {
  const record: FamilyRecord = {
    attributeTypes: [attributeTypes.telephone, attributeTypes.dataConsent],
    relationships: [{ uuid: 'of-mother', personA: mother, personB: patient, type: 'mother' }],
    screenings: [],
    ...changes,
  };
  const sent: Array<{ body?: Body; request: string }> = [];
  /** What the server does not accept for now, such as `POST relationship`. */
  const refused = new Set<string>();

  const readRelationship = ({ personA, personB, type, ...relationship }: SyntheticRelationship) => {
    const readPerson = (person: SyntheticPerson) => ({
      age: null,
      attributes: [],
      birthdate: null,
      dead: false,
      isPatient: false,
      ...person,
    });
    return {
      endDate: null,
      startDate: null,
      ...relationship,
      personA: readPerson(personA),
      personB: readPerson(personB),
      relationshipType: kinds[type],
    };
  };
  const read = (resource: string, uuid: string | undefined, search: string): unknown => {
    const stored = record.relationships.map(readRelationship);
    const matches = [mother, sister].filter(({ display }) => display.toLowerCase().includes(search.toLowerCase()));

    if (resource === 'relationship' && uuid) {
      return stored.find((relationship) => relationship.uuid === uuid);
    }
    return {
      results: {
        encounter: () => record.screenings,
        patient: () =>
          matches
            .filter(({ isPatient }) => isPatient)
            .map((person) => ({ uuid: person.uuid, identifiers: [], person })),
        person: () => matches,
        personattributetype: () => record.attributeTypes.map((type) => ({ uuid: type })),
        programenrollment: () => [],
        relationship: () => stored,
        relationshiptype: () =>
          Object.values(kinds).map(({ aIsToB, bIsToA, uuid: type, weight }) => ({
            uuid: type,
            displayAIsToB: aIsToB,
            displayBIsToA: bIsToA,
            weight,
          })),
      }[resource](),
    };
  };

  vi.mocked(openmrsFetch).mockImplementation(async (url, { body, method = 'GET' } = {}) => {
    const { pathname, searchParams } = new URL(url.replace('/ws/rest/v1/', '/'), 'http://server');
    if (pathname.includes('/fhir2/')) {
      return { data: { entry: [] } } as FetchResponse;
    }
    const path = pathname.slice(1);
    const request = `${method} ${path}`;
    if (method !== 'GET') {
      sent.push({ ...(body ? { body: JSON.parse(body as string) } : {}), request });
    }
    if (refused.has(request)) {
      throw new Error('Synthetic failure');
    }
    const [resource, uuid] = path.split('/');
    return {
      data: method === 'GET' ? read(resource, uuid, searchParams.get('q') ?? '') : { uuid: `new-${resource}` },
    } as FetchResponse;
  });
  vi.mocked(useOpenmrsFetchAll).mockImplementation(useWholeAnswer as unknown as typeof useOpenmrsFetchAll);
  vi.mocked(useConfig<ConfigObject>).mockReturnValue(getDefaultsFromConfigSchema<ConfigObject>(configSchema));

  return { refused, sent };
}

/** The texts of a list, row by row and without its header. */
export const readRows = () =>
  screen
    .getAllByRole('row')
    .slice(1)
    .map((row) =>
      within(row)
        .getAllByRole('cell')
        .map(({ textContent }) => textContent.replace(/\s+/g, ' ')),
    );

/** What the framework gives to every panel. */
export const getPanelProps = () => ({
  closeWorkspace: vi.fn().mockResolvedValue(true),
  groupProps: { patientUuid: patient.uuid },
  isRootWorkspace: true,
  launchChildWorkspace: vi.fn().mockResolvedValue(true),
  showActionMenu: false,
  windowName: 'patient-chart-family-record-forms',
  windowProps: null,
  workspaceName: 'synthetic-workspace',
  workspaceProps: { patientUuid: patient.uuid },
});
