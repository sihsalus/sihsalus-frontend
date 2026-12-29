import { openmrsFetch } from '@openmrs/esm-framework';
import { getCohortMembers } from './cohort-builder.resources';

const mockFetch = vi.mocked(openmrsFetch);

const members = Array.from({ length: 101 }, (_, index) => ({
  patientId: index + 1,
  patientUuid: `patient-${index + 1}`,
}));

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-29T12:00:00'), toFake: ['Date'] });
  mockFetch.mockImplementation((url: string) => {
    const { pathname, searchParams } = new URL(url, 'http://localhost');
    if (pathname.endsWith('/membership')) {
      const start = Number(searchParams.get('startIndex'));
      return Promise.resolve({ data: { results: members.slice(start, start + 100) } }) as never;
    }
    const entry = searchParams
      .get('_id')
      .split(',')
      .filter((id) => id !== 'patient-101')
      .map((id) => ({
        resource: {
          id,
          birthDate: '2020-01-01',
          gender: 'female',
          name: [{ given: ['Ana', 'Luz'], family: 'Prueba' }],
        },
      }));
    return Promise.resolve({ data: { entry } }) as never;
  });
});

afterEach(() => {
  vi.useRealTimers();
});

it('brings everybody of a saved cohort with their names', async () => {
  const patients = await getCohortMembers('cohort-uuid');

  expect(patients).toHaveLength(101);
  expect(patients[0]).toEqual({ age: 6, gender: 'F', id: '1', name: 'Ana Luz Prueba', patientId: 1 });
  // Somebody without a record that can be read stays in the list, with the number that identifies them.
  expect(patients[100]).toMatchObject({ gender: '', id: '101', name: '' });

  const addresses = mockFetch.mock.calls.map(([url]) => String(url));
  expect(addresses.filter((url) => url.includes('/cohort/cohort-uuid/membership?'))).toHaveLength(2);
  expect(addresses.filter((url) => url.includes('/Patient?_id='))).toHaveLength(3);
});
