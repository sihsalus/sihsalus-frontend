import { openmrsFetch } from '@openmrs/esm-framework';

import { type EmergencyResponsiblePerson, saveEmergencyResponsiblePerson } from './patient-registration.resource';

const mockOpenmrsFetch = vi.mocked(openmrsFetch);

const responsiblePerson: EmergencyResponsiblePerson = {
  person: { names: [{ givenName: 'Rosa', familyName: 'Quispe', preferred: true }], gender: 'F' },
  relationshipTypeUuid: 'mother-uuid',
};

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
