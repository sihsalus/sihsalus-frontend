import { createAttachment, openmrsFetch, restBaseUrl } from '@openmrs/esm-framework';

import type { Mock } from 'vitest';
import {
  documentTypeConceptUuids,
  personDocumentNumberAttributeTypeUuid,
  personDocumentTypeAttributeTypeUuid,
} from './identity/identity-documents';
import {
  fetchPerson,
  fetchPersonRegistrationCopyData,
  generateIdentifier,
  savePatient,
  savePatientPhoto,
  savePatientPhotoAsAttachment,
  savePerson,
} from './patient-registration.resource';
import { peruDniPatientIdentifierTypeUuid } from './peru-registration-config';

const mockOpenmrsFetch = openmrsFetch as Mock;
const mockCreateAttachment = vi.mocked(createAttachment);

vi.mock('@openmrs/esm-framework', async () => ({
  ...(await vi.importActual('@openmrs/esm-framework')),
  createAttachment: vi.fn(),
  openmrsFetch: vi.fn(),
}));

beforeEach(() => {
  mockOpenmrsFetch.mockReset();
});

describe('fetchPerson', () => {
  it('requires fresh patient and person ages for online responsible-person searches', async () => {
    mockOpenmrsFetch.mockResolvedValue({ data: { results: [] } });
    const controller = new AbortController();
    await fetchPerson('Synthetic', controller, { requireFreshNetwork: true });
    expect(mockOpenmrsFetch).toHaveBeenCalledTimes(2);
    for (const [, options] of mockOpenmrsFetch.mock.calls) {
      expect(options).toEqual(
        expect.objectContaining({
          signal: controller.signal,
          cache: 'no-store',
          headers: { 'x-omrs-offline-caching-strategy': 'network-only-or-cache-only' },
          rejectOnAuthFailure: true,
        }),
      );
    }
  });

  it('brings the document that tells apart people with the same name', async () => {
    const dniIdentifier = { identifier: '45678912', identifierType: { uuid: peruDniPatientIdentifierTypeUuid } };
    const medicalRecord = { identifier: '10045', identifierType: { uuid: 'medical-record-type' } };
    mockOpenmrsFetch.mockImplementation((url: string) =>
      Promise.resolve({
        data: {
          results: url.startsWith(`${restBaseUrl}/patient`)
            ? [
                { uuid: 'patient-one', display: '10045 - Rosa Quispe', identifiers: [medicalRecord, dniIdentifier] },
                { uuid: 'patient-two', display: '10046 - Rosa Quispe', identifiers: [medicalRecord] },
              ]
            : [
                { uuid: 'patient-one', display: 'Rosa Quispe', attributes: [] },
                {
                  uuid: 'person-one',
                  display: 'Rosa Quispe',
                  attributes: [
                    {
                      attributeType: { uuid: personDocumentTypeAttributeTypeUuid },
                      value: { uuid: documentTypeConceptUuids.passport },
                    },
                    { attributeType: { uuid: personDocumentNumberAttributeTypeUuid }, value: 'AB123456' },
                  ],
                },
              ],
        },
      }),
    );

    const people = await fetchPerson('Rosa Quispe', new AbortController());

    expect(
      people.map(({ uuid, documentNumber, documentTypeConceptUuid }) => [
        uuid,
        documentNumber,
        documentTypeConceptUuid,
      ]),
    ).toEqual([
      ['patient-one', '45678912', documentTypeConceptUuids.dni],
      ['patient-two', undefined, undefined],
      ['person-one', 'AB123456', documentTypeConceptUuids.passport],
    ]);
  });

  it('preserves the existing offline search strategy', async () => {
    mockOpenmrsFetch.mockResolvedValue({ data: { results: [] } });
    const controller = new AbortController();
    await fetchPerson('Synthetic', controller, { requireFreshNetwork: false });
    for (const [, options] of mockOpenmrsFetch.mock.calls) {
      expect(options).toEqual({ signal: controller.signal });
    }
  });
});

describe('savePatient', () => {
  it('appends patient uuid in url if provided', () => {
    mockOpenmrsFetch.mockImplementationOnce((url) => url);
    savePatient(null, '1234');
    expect(mockOpenmrsFetch.mock.calls[0][0]).toEqual(`${restBaseUrl}/patient/1234`);
  });

  it('does not append patient uuid in url', () => {
    mockOpenmrsFetch.mockImplementationOnce(() => {});
    savePatient(null);
    expect(mockOpenmrsFetch.mock.calls[0][0]).toEqual(`${restBaseUrl}/patient/`);
  });

  it('rejects authentication failures instead of leaving patient writes pending', () => {
    savePatient(null);
    generateIdentifier('synthetic-source-uuid');

    expect(mockOpenmrsFetch).toHaveBeenNthCalledWith(
      1,
      `${restBaseUrl}/patient/`,
      expect.objectContaining({ rejectOnAuthFailure: true }),
    );
    expect(mockOpenmrsFetch).toHaveBeenNthCalledWith(
      2,
      `${restBaseUrl}/idgen/identifiersource/synthetic-source-uuid/identifier`,
      expect.objectContaining({ rejectOnAuthFailure: true }),
    );
  });
});

describe('savePerson', () => {
  it('posts to the OpenMRS person endpoint without patient identifiers', () => {
    const signal = new AbortController().signal;
    const person = {
      names: [
        {
          givenName: 'Maria',
          familyName: 'Quispe',
          preferred: true,
        },
      ],
      gender: 'F',
    };

    savePerson(person, signal);

    expect(mockOpenmrsFetch).toHaveBeenCalledWith(`${restBaseUrl}/person`, {
      headers: {
        'Content-Type': 'application/json',
      },
      method: 'POST',
      body: person,
      signal,
    });
  });
});

describe('fetchPersonRegistrationCopyData', () => {
  it('forwards the caller signal to the request', async () => {
    const signal = new AbortController().signal;
    mockOpenmrsFetch.mockResolvedValueOnce({ data: { uuid: 'responsible-person-uuid' } });

    await fetchPersonRegistrationCopyData('responsible-person-uuid', signal);

    expect(mockOpenmrsFetch).toHaveBeenCalledWith(
      expect.stringContaining(`${restBaseUrl}/person/responsible-person-uuid?v=`),
      { signal },
    );
  });
});

describe('savePatientPhoto', () => {
  it('posts complex obs metadata as multipart fields', async () => {
    const obsUrl = `${restBaseUrl}/obs`;
    const obsDatetime = '2026-05-29T05:00:00.000Z';

    mockOpenmrsFetch.mockResolvedValueOnce({});

    await savePatientPhoto(
      'patient-uuid',
      'data:image/png;base64,aGVsbG8=',
      obsUrl,
      obsDatetime,
      'patient-photo-concept-uuid',
    );

    expect(mockOpenmrsFetch).toHaveBeenCalledWith(
      obsUrl,
      expect.objectContaining({
        method: 'POST',
        body: expect.any(FormData),
      }),
    );

    const formData = mockOpenmrsFetch.mock.calls[0][1].body as FormData;
    expect(formData.get('patient')).toBe('patient-uuid');
    expect(formData.get('person')).toBe('patient-uuid');
    expect(formData.get('concept')).toBe('patient-photo-concept-uuid');
    expect(formData.get('obsDatetime')).toBe(obsDatetime);
    expect(formData.get('json')).toBe(
      JSON.stringify({
        person: 'patient-uuid',
        concept: 'patient-photo-concept-uuid',
        comment: 'Patient photo',
        groupMembers: [],
        obsDatetime,
      }),
    );

    const file = formData.get('file') as File;
    expect(file.name).toBe('patient-photo.png');
    expect(file.type).toBe('image/png');
  });

  it('forwards the caller abort signal to the attachment fallback', async () => {
    const signal = new AbortController().signal;

    await savePatientPhotoAsAttachment('patient-uuid', 'data:image/png;base64,aGVsbG8=', signal);

    expect(mockCreateAttachment).toHaveBeenCalledWith(
      'patient-uuid',
      expect.objectContaining({
        fileDescription: 'Patient photo',
        fileName: 'patient-photo.png',
      }),
      signal,
    );
  });

  it('names the photo with the extension of its content, because the server compares them', async () => {
    mockOpenmrsFetch.mockResolvedValueOnce({});

    await savePatientPhoto(
      'patient-uuid',
      'data:image/jpeg;base64,aGVsbG8=',
      `${restBaseUrl}/obs`,
      '2026-12-23T10:00:00.000-0500',
      'patient-photo-concept-uuid',
    );

    const body = mockOpenmrsFetch.mock.lastCall?.[1]?.body as FormData;
    const file = body.get('file') as File;
    expect(file.name).toBe('patient-photo.jpg');
    expect(file.type).toBe('image/jpeg');
    await expect(file.text()).resolves.toBe('hello');
  });
});
