import { openmrsFetch } from '@openmrs/esm-framework';
import { getCohortMembers } from './cohort-builder.resources';

const mockFetch = vi.mocked(openmrsFetch);

const members = Array.from({ length: 101 }, (_, index) => ({
  voided: index === 1,
  patient: {
    patientId: index + 1,
    identifiers: [
      { identifier: `HC-${index + 1}`, preferred: false },
      { identifier: `4100000${index + 1}`, preferred: index !== 100 },
    ],
    person: { age: 6, display: `Ana Luz Prueba ${index + 1}`, gender: 'F' },
  },
}));

beforeEach(() => {
  mockFetch.mockImplementation((url: string) => {
    const start = Number(new URL(url, 'http://localhost').searchParams.get('startIndex'));
    return Promise.resolve({ data: { results: members.slice(start, start + 100) } }) as never;
  });
});

it('brings everybody of a saved cohort with their names', async () => {
  const patients = await getCohortMembers('cohort-uuid');

  // Whoever was taken out of the list is not in it any more.
  expect(patients).toHaveLength(100);
  expect(patients[0]).toEqual({
    age: 6,
    gender: 'F',
    id: '1',
    identifier: '41000001',
    name: 'Ana Luz Prueba 1',
    patientId: 1,
  });
  expect(patients.at(-1)).toMatchObject({ id: '101', identifier: 'HC-101' });

  const addresses = mockFetch.mock.calls.map(([url]) => String(url));
  expect(addresses).toHaveLength(2);
  expect(addresses[0]).toContain('/cohortm/cohortmember?cohort=cohort-uuid&');
});
