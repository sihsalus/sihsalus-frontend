import { openmrsFetch } from '@openmrs/esm-framework';

import {
  buildDyakuPatient,
  buildLocalPatient,
  type OpenmrsFetchMock,
  testConfig,
  testDni,
} from '../../test-utils/dyaku-fixtures';

import type { DemographicField } from './demographics';
import {
  fetchDyakuPatients,
  findLocalPatient,
  getDniFromDyakuPatient,
  getDyakuProblem,
  isPeruvianDni,
  registerDyakuPatient,
  updateFromDyakuPatient,
} from './dyaku-patients.resource';
import type { DyakuPatient, LocalPatient } from './dyaku-patients.types';

vi.mock('@openmrs/esm-framework', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@openmrs/esm-framework')>()),
  omrsOfflineCachingStrategyHttpHeaderName: 'x-omrs-offline-caching-strategy',
}));

const mockOpenmrsFetch = openmrsFetch as unknown as OpenmrsFetchMock;
const mockFetch = vi.fn();
const dniTypeSystem = 'https://www.gob.pe/minsa/RENHICE/fhir/CodeSystem/IdspersonaPeru';

const ok = (data: unknown) => ({ ok: true, status: 200, data });
const writes = () => mockOpenmrsFetch.mock.calls.filter(([, options]) => options?.method === 'POST');
const patientWrites = () => writes().filter(([url]) => /\/patient(?:\/|$)/.test(url));
const getProblem = (attempt: Promise<unknown>) => attempt.then(() => 'saved', getDyakuProblem);
const register = (patient = buildDyakuPatient()) => getProblem(registerDyakuPatient(patient, testConfig));
const update = (fields: Array<DemographicField>, patient = buildDyakuPatient()) =>
  getProblem(updateFromDyakuPatient(patient, 'local-uuid', fields, testConfig));

function mockLocalPatients(...results: Array<LocalPatient>) {
  const fallback = mockOpenmrsFetch.getMockImplementation();
  mockOpenmrsFetch.mockImplementation((url, options) =>
    url.startsWith('/ws/rest/v1/patient?') ? Promise.resolve(ok({ results })) : fallback(url, options),
  );
}

function mockLocationBehavior(locationBehavior: string, location: { uuid: string; retired: boolean }) {
  const fallback = mockOpenmrsFetch.getMockImplementation();
  mockOpenmrsFetch.mockImplementation((url, options) => {
    if (url.includes('/patientidentifiertype/')) {
      return Promise.resolve(
        ok({ uuid: url.includes('dni-uuid') ? 'dni-uuid' : 'hsc-uuid', retired: false, locationBehavior }),
      );
    }
    return url.includes('/location/') ? Promise.resolve(ok(location)) : fallback(url, options);
  });
}

function mockBundle(...patients: Array<DyakuPatient>) {
  mockFetch.mockResolvedValue({
    ok: true,
    json: async () => ({
      resourceType: 'Bundle',
      type: 'searchset',
      entry: patients.map((resource) => ({ resource })),
    }),
  });
}

beforeEach(() => {
  mockFetch.mockReset();
  vi.stubGlobal('fetch', mockFetch);
  mockOpenmrsFetch.mockReset();
  mockOpenmrsFetch.mockImplementation(async (url, options) => {
    if (url.includes('/patientidentifiertype/')) {
      return ok({
        uuid: url.includes('dni-uuid') ? 'dni-uuid' : 'hsc-uuid',
        retired: false,
        locationBehavior: 'NOT_USED',
      });
    }
    if (url.includes('/idgen/')) return ok({ identifier: 'HCE-NEW' });
    if (options?.method === 'POST') return ok({ uuid: 'local-uuid' });
    return ok({ results: [] });
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('query to MINSA', () => {
  it('asks only for the complete DNI and keeps the records that prove it is a DNI', async () => {
    const otherDocument = buildDyakuPatient({ id: 'other', identifier: [{ system: 'HC', value: testDni }] });
    mockBundle(otherDocument, buildDyakuPatient());

    const { patients, hasOnlyOtherDocuments } = await fetchDyakuPatients('https://fhir.test', testDni);

    expect(patients.map(({ id }) => id)).toEqual(['synthetic-1']);
    expect(hasOnlyOtherDocuments).toBe(false);
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(mockFetch.mock.calls[0][0]).toBe(`https://fhir.test/Patient?identifier=${testDni}&_count=50`);
    expect(mockFetch.mock.calls[0][1]).toMatchObject({ cache: 'no-store' });
  });

  it.each(['', '1', '1234567', '123456789', ' 12345678', '1234567a'])('never sends "%s" to MINSA', async (value) => {
    expect(isPeruvianDni(value)).toBe(false);
    await expect(fetchDyakuPatients('https://fhir.test', value)).rejects.toThrow();
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('says when the number exists but not as a DNI', async () => {
    mockBundle(buildDyakuPatient({ identifier: [{ value: testDni }] }));
    expect(await fetchDyakuPatients('https://fhir.test', testDni)).toEqual({
      patients: [],
      hasOnlyOtherDocuments: true,
    });
  });

  it('puts the active and most recent records first', async () => {
    mockBundle(
      buildDyakuPatient({ id: 'inactive', active: false, meta: { lastUpdated: '2026-12-01T00:00:00Z' } }),
      buildDyakuPatient({ id: 'old', meta: { lastUpdated: '2025-01-01T00:00:00Z' } }),
      buildDyakuPatient({ id: 'new', active: true, meta: { lastUpdated: '2026-01-01T00:00:00Z' } }),
    );
    const { patients } = await fetchDyakuPatients('https://fhir.test', testDni);
    expect(patients.map(({ id }) => id)).toEqual(['new', 'old', 'inactive']);
  });

  it('accepts a valid empty answer', async () => {
    mockBundle();
    expect(await fetchDyakuPatients('https://fhir.test', testDni)).toEqual({
      patients: [],
      hasOnlyOtherDocuments: false,
    });
  });

  it.each([
    { resourceType: 'OperationOutcome' },
    { resourceType: 'Bundle', type: 'searchset', entry: [{}] },
    {
      resourceType: 'Bundle',
      type: 'searchset',
      entry: [{ resource: { ...buildDyakuPatient(), name: [{ family: 'A', _family: { extension: 'invalid' } }] } }],
    },
  ])('rejects an answer that is not a valid list of patients', async (answer) => {
    mockFetch.mockResolvedValue({ ok: true, json: async () => answer });
    expect(await getProblem(fetchDyakuPatients('https://fhir.test', testDni))).toBe('syncRemoteResponseInvalid');
  });

  it('rejects an error answer', async () => {
    mockFetch.mockResolvedValue({ ok: false, status: 500 });
    expect(await getProblem(fetchDyakuPatients('https://fhir.test', testDni))).toBe('syncRemoteResponseInvalid');
  });
});

describe('DNI evidence', () => {
  it.each([
    ['the legacy system', [{ system: 'urn:oid:2.16.840.1.113883.3.9143.2.1.5', value: testDni }], testDni],
    ['the official type', [{ type: { coding: [{ system: dniTypeSystem, code: '1' }] }, value: testDni }], testDni],
    ['no system nor type', [{ value: testDni }], null],
    ['another system', [{ system: 'passport', value: testDni }], null],
    ['a code without its system', [{ type: { coding: [{ code: 'DNI' }] }, value: testDni }], null],
    ['another official type', [{ type: { coding: [{ system: dniTypeSystem, code: '2' }] }, value: testDni }], null],
    [
      'a system contradicted by its type',
      [
        {
          system: 'urn:oid:2.16.840.1.113883.3.9143.2.1.5',
          type: { coding: [{ system: dniTypeSystem, code: '3' }] },
          value: testDni,
        },
      ],
      null,
    ],
    [
      'two different numbers',
      [
        { system: 'urn:oid:2.16.840.1.113883.3.9143.2.1.5', value: testDni },
        { system: 'urn:oid:2.16.840.1.113883.3.9143.2.1.5', value: '00000002' },
      ],
      null,
    ],
    ['a number of seven digits', [{ system: 'urn:oid:2.16.840.1.113883.3.9143.2.1.5', value: '1234567' }], null],
  ])('reads the DNI from %s', (_name, identifier, expected) => {
    expect(getDniFromDyakuPatient(buildDyakuPatient({ identifier }))).toBe(expected);
  });
});

describe('local identity lookup', () => {
  const find = () => findLocalPatient(testDni, 'dni-uuid');

  it('requests fresh data with every part of the name', async () => {
    mockLocalPatients(buildLocalPatient());
    expect(await find()).toMatchObject({ uuid: 'local-uuid' });
    const [url, options] = mockOpenmrsFetch.mock.calls[0];
    expect(options).toMatchObject({
      cache: 'no-store',
      rejectOnAuthFailure: true,
      headers: { 'x-omrs-offline-caching-strategy': 'network-only-or-cache-only' },
    });
    const query = new URLSearchParams(url.split('?')[1]);
    expect(query.get('v')).toContain(
      'preferredName:(uuid,prefix,givenName,middleName,familyNamePrefix,familyName,familyName2,familyNameSuffix,degree)',
    );
    // Without its name, OpenMRS ignores the search because of the parameter that makes the URL unique.
    expect(query.get('s')).toBe('patientByIdentifier');
    expect(query.get('identifier')).toBe(testDni);
  });

  it('confirms the absence only with a valid empty list', async () => {
    expect(await find()).toBeNull();
  });

  it.each([401, 403, 500])('does not confirm the absence after HTTP %i', async (status) => {
    mockOpenmrsFetch.mockRejectedValue({ status, message: 'PRIVATE-ID-AND-TRACE' });
    expect(await getProblem(find())).toBe('syncLocalLookupFailed');
  });

  it.each([
    undefined,
    {},
    { results: null },
    { results: [], links: [{ rel: 'next' }] },
    { results: [{ ...buildLocalPatient(), person: undefined }] },
    { results: [buildLocalPatient({ preferredName: { givenName: 'Ana' } })] },
  ])('rejects an incomplete answer', async (data) => {
    mockOpenmrsFetch.mockResolvedValue(ok(data));
    expect(await getProblem(find())).toBe('syncLocalLookupFailed');
  });

  it.each([
    ['two records', [buildLocalPatient(), buildLocalPatient({}, { uuid: 'another' })]],
    ['a voided record', [buildLocalPatient({}, { voided: true })]],
    [
      'the same number in another document',
      [
        buildLocalPatient(
          {},
          { identifiers: [{ identifier: testDni, identifierType: { uuid: 'passport' }, voided: false }] },
        ),
      ],
    ],
    ['a malformed record', [{}]],
  ])('never chooses among %s', async (_name, results) => {
    mockOpenmrsFetch.mockResolvedValue(ok({ results }));
    expect(await getProblem(find())).toBe('syncIdentityAmbiguous');
  });
});

describe('registering a patient', () => {
  it('creates the record with both surnames, a new HC and the exact DNI', async () => {
    const patient = buildDyakuPatient({ telecom: [{ system: 'phone', value: '987654321' }] });
    expect(await register(patient)).toBe('saved');
    expect(patientWrites()).toHaveLength(1);
    expect(patientWrites()[0][0]).toBe('/ws/rest/v1/patient');
    expect(patientWrites()[0][1].body).toEqual({
      person: {
        names: [
          { givenName: 'ANA', middleName: 'LUCIA', familyName: 'QUISPE', familyName2: 'MAMANI', preferred: true },
        ],
        gender: 'F',
        birthdate: '1990-01-01',
        birthdateEstimated: false,
        attributes: [{ attributeType: 'phone-uuid', value: '987654321' }],
      },
      identifiers: [
        { identifier: 'HCE-NEW', identifierType: 'hsc-uuid', preferred: true },
        { identifier: testDni, identifierType: 'dni-uuid', preferred: false },
      ],
    });
  });

  it('does not create a second record when someone registered the patient meanwhile', async () => {
    mockLocalPatients(buildLocalPatient());
    expect(await register()).toBe('syncLocalRecordChanged');
    expect(writes()).toEqual([]);
  });

  it.each([
    ['name', { name: [] }],
    ['surname', { name: [{ given: ['ANA'] }] }],
    ['real date of birth', { birthDate: '2020-02-30' }],
    ['full date of birth', { birthDate: '2020' }],
    ['sex', { gender: undefined }],
    ['known sex', { gender: 'unknown' as const }],
  ])('does not use an HC number for a patient without %s', async (_name, changes) => {
    expect(await register(buildDyakuPatient(changes))).toBe('syncPatientDataInvalid');
    expect(writes()).toEqual([]);
  });

  it('rejects inactive records and records without a DNI before looking anything up', async () => {
    expect(await register(buildDyakuPatient({ active: false }))).toBe('syncIdentityInvalid');
    expect(await register(buildDyakuPatient({ identifier: [{ value: testDni }] }))).toBe('syncIdentityInvalid');
    expect(mockOpenmrsFetch).not.toHaveBeenCalled();
  });

  it('uses only the configured and verified location when the document requires one', async () => {
    mockLocationBehavior('REQUIRED', { uuid: 'loc-uuid', retired: false });
    expect(await register()).toBe('saved');
    expect(patientWrites()[0][1].body.identifiers).toEqual([
      expect.objectContaining({ location: 'loc-uuid' }),
      expect.objectContaining({ location: 'loc-uuid' }),
    ]);
  });

  it.each([
    ['REQUIRED', { uuid: 'another-location', retired: false }],
    ['REQUIRED', { uuid: 'loc-uuid', retired: true }],
    [undefined, { uuid: 'loc-uuid', retired: false }],
  ])('does not guess the location (%s, %o)', async (locationBehavior, location) => {
    mockLocationBehavior(locationBehavior, location);
    expect(await register()).toBe('syncMetadataInvalid');
    expect(writes()).toEqual([]);
  });

  it.each([undefined, '', 123])('does not create the patient with the HC number %s', async (identifier) => {
    const fallback = mockOpenmrsFetch.getMockImplementation();
    mockOpenmrsFetch.mockImplementation((url, options) =>
      url.includes('/idgen/') ? Promise.resolve(ok({ identifier })) : fallback(url, options),
    );
    expect(await register()).toBe('syncWriteUnconfirmed');
    expect(patientWrites()).toEqual([]);
  });
});

describe('updating a patient', () => {
  it('corrects the same name and keeps its other parts', async () => {
    mockLocalPatients(
      buildLocalPatient({
        preferredName: {
          uuid: 'name-uuid',
          prefix: 'Sra.',
          givenName: 'Ana',
          middleName: 'Lucía',
          familyNamePrefix: null,
          familyName: 'Quispe',
          familyName2: 'Mamami',
          familyNameSuffix: null,
          degree: null,
        },
      }),
    );
    expect(await update(['familyName2'])).toBe('saved');
    expect(patientWrites()).toHaveLength(1);
    expect(patientWrites()[0][0]).toBe('/ws/rest/v1/patient/local-uuid');
    expect(patientWrites()[0][1].body).toEqual({
      person: {
        names: [
          {
            uuid: 'name-uuid',
            prefix: 'Sra.',
            givenName: 'Ana',
            middleName: 'Lucía',
            familyName: 'Quispe',
            familyName2: 'MAMANI',
            preferred: true,
          },
        ],
      },
    });
  });

  it('sends only the chosen data, never identifiers nor what MINSA lacks', async () => {
    mockLocalPatients(buildLocalPatient());
    const patient = buildDyakuPatient({ gender: undefined, telecom: [{ system: 'email', value: 'ana@example.test' }] });
    expect(await update(['gender', 'birthdate', 'phone', 'email'], patient)).toBe('saved');
    expect(writes()).toHaveLength(1);
    expect(patientWrites()[0][1].body).toEqual({
      person: {
        birthdate: '1990-01-01',
        birthdateEstimated: false,
        attributes: [{ attributeType: 'email-uuid', value: 'ana@example.test' }],
      },
    });
  });

  it('writes nothing when there is nothing to change', async () => {
    mockLocalPatients(buildLocalPatient());
    expect(await update([])).toBe('saved');
    expect(writes()).toEqual([]);
  });

  it.each([
    ['is no longer registered', []],
    ['is now in another record', [buildLocalPatient({}, { uuid: 'another-uuid' })]],
  ])('stops when the DNI %s', async (_name, results) => {
    mockLocalPatients(...results);
    expect(await update(['gender'])).toBe('syncLocalRecordChanged');
    expect(writes()).toEqual([]);
  });

  it.each([{}, { uuid: 'another-uuid' }])('does not report as saved the answer %o', async (answer) => {
    mockLocalPatients(buildLocalPatient());
    const fallback = mockOpenmrsFetch.getMockImplementation();
    mockOpenmrsFetch.mockImplementation((url, options) =>
      options?.method === 'POST' ? Promise.resolve(ok(answer)) : fallback(url, options),
    );
    expect(await update(['gender'])).toBe('syncWriteUnconfirmed');
  });

  it('does not retry an unconfirmed write nor disclose its raw error', async () => {
    mockLocalPatients(buildLocalPatient());
    const fallback = mockOpenmrsFetch.getMockImplementation();
    mockOpenmrsFetch.mockImplementation((url, options) =>
      options?.method === 'POST'
        ? Promise.reject(new Error('PRIVATE-ID TRACE https://private.test'))
        : fallback(url, options),
    );
    expect(await update(['gender'])).toBe('syncWriteUnconfirmed');
    expect(writes()).toHaveLength(1);
  });

  it('blocks two simultaneous saves of the same DNI and then releases it', async () => {
    mockLocalPatients(buildLocalPatient());
    const first = update(['gender']);
    expect(await update(['gender'])).toBe('syncInProgress');
    expect(await first).toBe('saved');
    expect(await update(['gender'])).toBe('saved');
  });
});
