import { openmrsFetch } from '@openmrs/esm-framework';
import type { Patient } from '../../../types';
import { createCohort } from './search-history-options.resources';

const mockFetch = vi.mocked(openmrsFetch);

const patients: Array<Patient> = Array.from({ length: 12 }, (_, index) => ({
  id: String(index + 1),
  identifier: `4100000${index + 1}`,
  name: `Synthetic ${index + 1}`,
  age: 30,
  gender: 'F',
}));

const cohort = {
  name: 'Synthetic list',
  description: 'Synthetic description',
  cohortType: 'list-of-a-user',
  location: 'hospital',
  patients,
};

beforeEach(() => {
  mockFetch.mockImplementation((url: string) => {
    const identifier = new URL(url, 'http://localhost').searchParams.get('identifier');
    const patient = patients.find((each) => each.identifier === identifier);
    // Somebody else has the same number in another document.
    const results = patient
      ? [
          { patientId: 900, uuid: 'somebody-else' },
          { patientId: Number(patient.id), uuid: `patient-${patient.id}` },
        ]
      : [];
    return Promise.resolve({ data: { results } }) as never;
  });
});

const saved = () => mockFetch.mock.calls.filter(([, options]) => options?.method === 'POST');

it('saves the people of a search as a patient list', async () => {
  await createCohort(cohort);

  expect(saved()).toHaveLength(1);
  const [url, options] = saved()[0];
  expect(url).toMatch(/\/cohortm\/cohort$/);
  expect(options.body).toMatchObject({
    name: 'Synthetic list',
    description: 'Synthetic description',
    cohortType: 'list-of-a-user',
    location: 'hospital',
    groupCohort: false,
  });
  const { cohortMembers } = options.body as unknown as { cohortMembers: Array<{ patient: string }> };
  expect(cohortMembers.map(({ patient }) => patient)).toEqual(patients.map(({ id }) => `patient-${id}`));
});

it.each([
  ['whose number belongs to somebody else', { ...patients[0], id: '77' }],
  ['without a number', { ...patients[0], identifier: undefined }],
])('does not save a list that leaves out a person %s', async (_, patient) => {
  await expect(createCohort({ ...cohort, patients: [...patients, patient] })).rejects.toThrow();

  expect(saved()).toHaveLength(0);
});
