import { type FetchResponse, openmrsFetch } from '@openmrs/esm-api';
import { getSynchronizationItems } from '@openmrs/esm-offline';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchCurrentPatient, getOfflineRegistrationPatients } from './current-patient';

vi.mock('@openmrs/esm-api');

const mockOpenmrsFetch = vi.mocked(openmrsFetch);
const mockGetSynchronizationItems = vi.mocked(getSynchronizationItems);

vi.mock('../openmrs-fetch', () => ({
  openmrsFetch: vi.fn(),
  fhirBaseUrl: '/ws/fhir2/R4',
}));

vi.mock('@openmrs/esm-offline', () => ({
  getSynchronizationItems: vi.fn(),
}));

describe('fetchPatientData', () => {
  beforeEach(() => {
    mockGetSynchronizationItems.mockResolvedValue([]);
  });

  it('should return null when patientUuid is falsy', async () => {
    const result = await fetchCurrentPatient('');
    expect(result).toBeNull();
  });

  it('should return online patient data when available', async () => {
    const mockPatient = { id: '123', name: [{ given: ['John'], family: 'Doe' }] };
    mockOpenmrsFetch.mockResolvedValue({ data: mockPatient, ok: true } as Partial<FetchResponse> as FetchResponse);

    const result = await fetchCurrentPatient('123');
    expect(result).toEqual(mockPatient);
  });

  it('returns online patient data when the local queue is unavailable', async () => {
    const mockPatient = { id: '123', name: [{ given: ['John'], family: 'Doe' }] };
    mockOpenmrsFetch.mockResolvedValue({ data: mockPatient, ok: true } as Partial<FetchResponse> as FetchResponse);
    mockGetSynchronizationItems.mockRejectedValue(new Error('Offline queue operation is unavailable.'));

    await expect(fetchCurrentPatient('123')).resolves.toEqual(mockPatient);
  });

  it.each([
    ['M', 'male'],
    ['F', 'female'],
    ['O', 'other'],
    ['U', 'unknown'],
    ['male', 'male'],
    ['female', 'female'],
    ['other', 'other'],
    ['unknown', 'unknown'],
    [undefined, undefined],
    ['unrecognized', undefined],
  ])('returns a FHIR patient for an offline registration with gender %s', async (storedGender, expectedGender) => {
    const patient = { id: '123', gender: storedGender, name: [{ given: ['Synthetic'] }] };
    const registration = { fhirPatient: Object.freeze(patient), patient: { person: { gender: storedGender } } };
    mockOpenmrsFetch.mockRejectedValue(new Error('Network unavailable'));
    mockGetSynchronizationItems.mockResolvedValue([registration]);

    await expect(fetchCurrentPatient('123')).resolves.toEqual({
      ...patient,
      resourceType: 'Patient',
      gender: expectedGender,
    });
    expect(registration.fhirPatient).not.toHaveProperty('resourceType');
    expect(registration.patient.person.gender).toBe(storedGender);
  });

  it('preserves existing FHIR patient fields and skips items without an identifiable patient', async () => {
    const patient = {
      resourceType: 'Patient',
      id: '123',
      gender: 'female',
      active: true,
      identifier: [{ value: 'synthetic' }],
    };
    mockGetSynchronizationItems.mockResolvedValue([
      {},
      { fhirPatient: {} },
      { fhirPatient: { resourceType: 'Practitioner', id: 'other' } },
      { fhirPatient: patient },
    ]);
    await expect(getOfflineRegistrationPatients()).resolves.toEqual([patient]);
    expect(mockGetSynchronizationItems).toHaveBeenCalledWith('patient-registration');
  });

  it('only reads the server when the caller disables local registrations', async () => {
    const error = new Error('Network unavailable');
    mockOpenmrsFetch.mockRejectedValue(error);
    await expect(fetchCurrentPatient('123', undefined, false)).rejects.toBe(error);
    expect(mockGetSynchronizationItems).not.toHaveBeenCalled();
  });

  it('should throw an error when both online and offline fetches fail', async () => {
    const onlineError = new Error('Network error');
    mockOpenmrsFetch.mockRejectedValue(onlineError);
    mockGetSynchronizationItems.mockRejectedValue(new Error('Offline queue operation is unavailable.'));

    await expect(fetchCurrentPatient('123')).rejects.toBe(onlineError);
  });

  it('surfaces a queue failure when the online request completes without a patient', async () => {
    const queueError = new Error('Offline queue operation is unavailable.');
    mockOpenmrsFetch.mockResolvedValue({ data: null, ok: false } as Partial<FetchResponse> as FetchResponse);
    mockGetSynchronizationItems.mockRejectedValue(queueError);

    await expect(fetchCurrentPatient('123')).rejects.toBe(queueError);
  });
});
