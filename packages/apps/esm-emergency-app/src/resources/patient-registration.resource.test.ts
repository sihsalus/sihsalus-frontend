import { openmrsFetch } from '@openmrs/esm-framework';

import {
  type EmergencyPatientPayload,
  type EmergencyResponsiblePerson,
  saveEmergencyPatient,
  saveEmergencyResponsiblePerson,
} from './patient-registration.resource';

const mockOpenmrsFetch = vi.mocked(openmrsFetch);

const responsiblePerson: EmergencyResponsiblePerson = {
  person: { names: [{ givenName: 'Rosa', familyName: 'Quispe', preferred: true }], gender: 'F' },
  relationshipTypeUuid: 'mother-uuid',
};

describe('saveEmergencyPatient', () => {
  const patient: EmergencyPatientPayload = {
    person: { gender: 'M' },
    identifiers: [{ identifier: '10045', identifierType: 'number', location: 'emergency', preferred: true }],
  };
  // What the server answers to a new patient: the numbers come only inside a text.
  const created = {
    uuid: 'patient-uuid',
    display: '10045 - DESCONOCIDO (10045)',
    identifiers: [{ uuid: 'hc', display: 'N° Historia Clínica = 10045' }],
    person: { display: 'DESCONOCIDO (10045)' },
  };

  it('reads the new patient again to have its numbers', async () => {
    const saved = {
      ...created,
      identifiers: [{ uuid: 'hc', identifier: '10045', identifierType: { uuid: 'number', display: 'HC' } }],
    };
    mockOpenmrsFetch.mockResolvedValueOnce({ data: created } as never);
    mockOpenmrsFetch.mockResolvedValueOnce({ data: saved } as never);

    await expect(saveEmergencyPatient(patient)).resolves.toEqual(saved);
    expect(mockOpenmrsFetch).toHaveBeenNthCalledWith(
      1,
      '/ws/rest/v1/patient',
      expect.objectContaining({ method: 'POST', body: patient }),
    );
    expect(mockOpenmrsFetch.mock.calls[1][0]).toMatch(/^\/ws\/rest\/v1\/patient\/patient-uuid\?v=custom:/);
  });

  it('does not report a registered patient as failed when it cannot be read again', async () => {
    mockOpenmrsFetch.mockResolvedValueOnce({ data: created } as never);
    mockOpenmrsFetch.mockRejectedValueOnce(new Error('Service unavailable'));

    await expect(saveEmergencyPatient(patient)).resolves.toEqual({ ...created, identifiers: [] });
  });

  it('fails when the patient is not registered', async () => {
    mockOpenmrsFetch.mockRejectedValueOnce(new Error('Service unavailable'));

    await expect(saveEmergencyPatient(patient)).rejects.toThrow();
    expect(mockOpenmrsFetch).toHaveBeenCalledTimes(1);
  });
});

describe('saveEmergencyResponsiblePerson', () => {
  it('creates a person, not a patient, and links them to the patient', async () => {
    mockOpenmrsFetch.mockResolvedValueOnce({ data: { uuid: 'person-uuid' } } as never);
    mockOpenmrsFetch.mockResolvedValueOnce({ data: {} } as never);

    await saveEmergencyResponsiblePerson('patient-uuid', responsiblePerson);

    expect(mockOpenmrsFetch.mock.calls.map(([url, options]) => [url, options?.body])).toEqual([
      ['/ws/rest/v1/person', responsiblePerson.person],
      [
        '/ws/rest/v1/relationship',
        { personA: 'person-uuid', personB: 'patient-uuid', relationshipType: 'mother-uuid' },
      ],
    ]);
  });

  it('does not link anyone when the server returns no person', async () => {
    mockOpenmrsFetch.mockResolvedValueOnce({ data: {} } as never);

    await expect(saveEmergencyResponsiblePerson('patient-uuid', responsiblePerson)).rejects.toThrow();
    expect(mockOpenmrsFetch).toHaveBeenCalledTimes(1);
  });
});
