import { openmrsFetch } from '@openmrs/esm-framework';

import type { ConfigObject } from '../config-schema';

import {
  BOOLEAN_NO,
  BOOLEAN_YES,
  getHivStatusBasedOnEnrollmentAndHTSEncounters,
  getViolenceOutcome,
  IPV_OUTCOME_NEGATIVE,
  IPV_OUTCOME_POSITIVE,
  saveContact,
} from './contact-list.resource';

vi.mock('@openmrs/esm-framework', async () => ({
  ...(await vi.importActual('@openmrs/esm-framework')),
  openmrsFetch: vi.fn(),
  restBaseUrl: '/ws/rest/v1',
  showModal: vi.fn(),
  showSnackbar: vi.fn(),
}));

vi.mock('swr', () => ({
  mutate: vi.fn(),
}));

const mockOpenmrsFetch = vi.mocked(openmrsFetch);

const patientUuid = '11111111-1111-4111-8111-111111111111';
const contactUuid = '22222222-2222-4222-8222-222222222222';
const relationshipTypeUuid = '33333333-3333-4333-8333-333333333333';
const pnsApproachUuid = '2f3b088e-4cf7-4088-935a-2a353af4b4df';

const config = {
  maritalStatusPersonAttributeTypeUuid: '66666666-6666-4666-8666-666666666666',
  contactPersonAttributesUuid: {
    telephone: '14d4f066-15f5-102d-96e4-000c29c2a5d7',
    baselineHIVStatus: 'b978d331-e162-45b1-b9ca-65d3aa9a851f',
    contactCreated: 'e91775be-cf11-45e3-9b34-3c3f8849d4d6',
    preferedPnsAproach: '98c0a958-515e-4dec-a771-7a4cb9aa5492',
    livingWithContact: '1a951a91-231f-4a3a-9a22-e396fa93455c',
    contactipvOutcome: '81a8b164-befa-4cac-8978-da059082297c',
    dataConsent: '49ff9334-09d9-47d0-a236-72c0c9d4dea9',
  },
} as ConfigObject;

const everyType = new Set(Object.values(config.contactPersonAttributesUuid));

function postedBodiesFor(url: string) {
  return mockOpenmrsFetch.mock.calls
    .filter(([callUrl]) => callUrl === url)
    .map(([, options]) => JSON.parse(options.body as string));
}

describe('saveContact', () => {
  beforeEach(() => {
    mockOpenmrsFetch.mockReset();
    mockOpenmrsFetch.mockResolvedValue({ data: {} } as Awaited<ReturnType<typeof openmrsFetch>>);
  });

  it('stores PNS coded attributes with OCL concept UUIDs for existing contacts', async () => {
    await saveContact(
      {
        mode: 'search',
        personA: patientUuid,
        personB: contactUuid,
        relationshipType: relationshipTypeUuid,
        relationshipDirection: 'bIsToA',
        baselineStatus: IPV_OUTCOME_POSITIVE,
        preferedPNSAproach: pnsApproachUuid,
        livingWithClient: BOOLEAN_YES,
        ipvOutcome: IPV_OUTCOME_NEGATIVE,
        dataConsent: true,
      },
      config,
      everyType,
    );

    expect(postedBodiesFor(`/ws/rest/v1/person/${contactUuid}/attribute`)).toEqual(
      expect.arrayContaining([
        {
          attributeType: config.contactPersonAttributesUuid.baselineHIVStatus,
          value: IPV_OUTCOME_POSITIVE,
        },
        {
          attributeType: config.contactPersonAttributesUuid.preferedPnsAproach,
          value: pnsApproachUuid,
        },
        {
          attributeType: config.contactPersonAttributesUuid.livingWithContact,
          value: BOOLEAN_YES,
        },
        {
          attributeType: config.contactPersonAttributesUuid.contactipvOutcome,
          value: IPV_OUTCOME_NEGATIVE,
        },
        {
          attributeType: config.contactPersonAttributesUuid.dataConsent,
          value: BOOLEAN_YES,
        },
      ]),
    );
  });

  it('marks newly created contacts with the OCL yes concept UUID', async () => {
    mockOpenmrsFetch
      .mockResolvedValueOnce({ data: { uuid: contactUuid } } as Awaited<ReturnType<typeof openmrsFetch>>)
      .mockResolvedValue({ data: {} } as Awaited<ReturnType<typeof openmrsFetch>>);

    await saveContact(
      {
        mode: 'create',
        personA: patientUuid,
        relationshipType: relationshipTypeUuid,
        relationshipDirection: 'bIsToA',
        dataConsent: true,
        personBInfo: {
          givenName: 'Ana',
          familyName: 'Perez',
          familyName2: 'Rojas',
          gender: 'F',
          birthdate: new Date('1990-01-01'),
        },
      },
      config,
      everyType,
    );

    const [, createPersonOptions] = mockOpenmrsFetch.mock.calls.find(([url]) => url === '/ws/rest/v1/person');
    const createPersonPayload = JSON.parse(createPersonOptions.body as string);

    expect(createPersonPayload.attributes).toEqual(
      expect.arrayContaining([
        {
          attributeType: config.contactPersonAttributesUuid.contactCreated,
          value: BOOLEAN_YES,
        },
        {
          attributeType: config.contactPersonAttributesUuid.dataConsent,
          value: BOOLEAN_YES,
        },
      ]),
    );
    expect(mockOpenmrsFetch.mock.calls.map(([url]) => url)).not.toContain('/ws/rest/v1/patient');
  });

  it('leaves out what the server does not know, which would make it refuse the whole contact', async () => {
    await saveContact(
      {
        mode: 'search',
        personA: patientUuid,
        personB: contactUuid,
        relationshipType: relationshipTypeUuid,
        relationshipDirection: 'bIsToA',
        baselineStatus: IPV_OUTCOME_POSITIVE,
        dataConsent: false,
      },
      config,
      new Set([config.contactPersonAttributesUuid.dataConsent]),
    );

    expect(postedBodiesFor(`/ws/rest/v1/person/${contactUuid}/attribute`)).toEqual([
      { attributeType: config.contactPersonAttributesUuid.dataConsent, value: BOOLEAN_NO },
    ]);
  });
});

describe('getHivStatusBasedOnEnrollmentAndHTSEncounters', () => {
  const screening = (result?: string) => ({
    uuid: 'screening',
    display: 'screening',
    encounterDatetime: '2026-01-02',
    obs: [{ uuid: 'obs', display: 'obs', value: result ? { uuid: 'answer', display: result } : null }],
  });

  it('only says that somebody is negative when a result says so', () => {
    expect(getHivStatusBasedOnEnrollmentAndHTSEncounters([], null)).toBe('Unknown');
    expect(getHivStatusBasedOnEnrollmentAndHTSEncounters([screening()], null)).toBe('Unknown');
    expect(getHivStatusBasedOnEnrollmentAndHTSEncounters([screening('Consejería realizada')], null)).toBe('Unknown');
    expect(getHivStatusBasedOnEnrollmentAndHTSEncounters([screening('Negativo')], null)).toBe('Negative');
  });

  it('says positive when any result, or the enrolment in the programme, says so', () => {
    expect(getHivStatusBasedOnEnrollmentAndHTSEncounters([screening('Negativo'), screening('Positivo')], null)).toBe(
      'Positive',
    );
    expect(
      getHivStatusBasedOnEnrollmentAndHTSEncounters([], { uuid: 'enrolment', program: { name: 'VIH', uuid: 'hiv' } }),
    ).toBe('Positive');
  });
});

describe('getViolenceOutcome', () => {
  it('needs one answer to detect violence, and all of them to rule it out', () => {
    expect(getViolenceOutcome(['', BOOLEAN_YES, ''])).toBe(IPV_OUTCOME_POSITIVE);
    expect(getViolenceOutcome([BOOLEAN_NO, BOOLEAN_NO, ''])).toBeUndefined();
    expect(getViolenceOutcome([BOOLEAN_NO, BOOLEAN_NO, BOOLEAN_NO])).toBe(IPV_OUTCOME_NEGATIVE);
  });
});
