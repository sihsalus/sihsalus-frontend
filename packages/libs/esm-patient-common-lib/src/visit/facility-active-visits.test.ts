import { type FetchResponse, openmrsFetch } from '@openmrs/esm-framework';
import { fetchFacilityActiveVisits } from './facility-active-visits';

vi.mock('@openmrs/esm-framework', () => ({
  openmrsFetch: vi.fn(),
  restBaseUrl: '/ws/rest/v1',
}));
const mockOpenmrsFetch = vi.mocked(openmrsFetch);
const search = { representation: 'custom:(uuid)', pageSize: 50 };
const page = (results: Array<unknown>, more = false) =>
  ({
    ok: true,
    data: { results, links: more ? [{ rel: 'next' }] : [] },
  }) as FetchResponse<unknown>;

beforeEach(() => {
  mockOpenmrsFetch.mockReset();
});

it('queries only the selected facility and its non-retired descendants, once each', async () => {
  const facility = { uuid: 'hospital' };
  const service = { uuid: 'upss', parentLocation: facility };
  const ward = { uuid: 'ward', parentLocation: service };
  const loop = { uuid: 'other', parentLocation: { uuid: 'other' } };
  mockOpenmrsFetch
    .mockResolvedValueOnce(
      page([
        facility,
        service,
        ward,
        loop,
        { uuid: 'outside' },
        { uuid: 'retired', retired: true, parentLocation: facility },
      ]),
    )
    .mockResolvedValue(page([]));

  await fetchFacilityActiveVisits('hospital', search);

  const [locationQuery, ...visits] = mockOpenmrsFetch.mock.calls.map(
    ([url]) => new URL(String(url), 'https://example.invalid'),
  );
  expect(locationQuery?.searchParams.get('tag')).toBe('Visit Location');
  expect(visits.map(({ searchParams }) => searchParams.get('location'))).toEqual(['hospital', 'upss', 'ward']);
});

it('retains the request limit of four locations in flight and preserves visit order', async () => {
  const locations = Array.from({ length: 8 }, (_, i) => ({
    uuid: 'room-' + i,
    parentLocation: { uuid: 'clinic' },
  }));
  let concurrent = 0;
  let peak = 0;
  mockOpenmrsFetch.mockResolvedValueOnce(page(locations)).mockImplementation(async (url) => {
    const location = new URL(String(url), 'https://example.invalid').searchParams.get('location');
    peak = Math.max(peak, ++concurrent);
    await Promise.resolve();
    concurrent--;
    return page([{ uuid: 'visit-' + location }]);
  });
  const visits = await fetchFacilityActiveVisits('clinic', search);
  expect(peak).toBe(4);
  expect(visits.map((visit) => visit.uuid)).toEqual(['visit-clinic', ...locations.map(({ uuid }) => 'visit-' + uuid)]);
});

it.each([401, 403, 503])('rejects the entire result if a later visit page fails with %s', async (status) => {
  mockOpenmrsFetch
    .mockResolvedValueOnce(page([]))
    .mockResolvedValueOnce(page([{ uuid: 'first' }], true))
    .mockResolvedValueOnce({
      ok: false,
      status,
      data: { results: [] },
    } as FetchResponse<unknown>);
  await expect(fetchFacilityActiveVisits('clinic', search)).rejects.toThrow();
  expect(mockOpenmrsFetch).toHaveBeenCalledTimes(3);
});
