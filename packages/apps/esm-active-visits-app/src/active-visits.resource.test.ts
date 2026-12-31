import { type FetchResponse, openmrsFetch } from '@openmrs/esm-framework';
import { getFacilityActiveVisits } from './active-visits.resource';

const mockOpenmrsFetch = vi.mocked(openmrsFetch);
const page = (results: Array<unknown>, more = false) =>
  ({
    ok: true,
    data: { results, links: more ? [{ rel: 'next' }] : [] },
  }) as FetchResponse<unknown>;

beforeEach(() => {
  mockOpenmrsFetch.mockReset();
});

describe('active visits facility hierarchy', () => {
  it('queries visits for one exact location without includeParentLocations', async () => {
    mockOpenmrsFetch.mockResolvedValueOnce(page([])).mockResolvedValueOnce(page([]));

    await getFacilityActiveVisits('upss-uuid');

    const requestUrl = String(mockOpenmrsFetch.mock.calls[1]?.[0]);
    const representation = new URL(requestUrl, 'https://example.invalid').searchParams.get('v');
    expect(requestUrl).toContain('/visit?');
    expect(requestUrl).toContain('location=upss-uuid');
    expect(requestUrl).not.toContain('includeParentLocations');
    expect(representation).toContain('person:(age,birthdate,display,gender,uuid');
  });

  it('never requests patient visits outside the login facility hierarchy', async () => {
    mockOpenmrsFetch.mockImplementation(async (url) => {
      const requestUrl = String(url);
      if (requestUrl.includes('/location?')) {
        return page([{ uuid: 'upss-uuid', parentLocation: { uuid: 'hospital-uuid' } }, { uuid: 'casita-uuid' }]);
      }

      return page([]);
    });

    await getFacilityActiveVisits('hospital-uuid');

    const visitUrls = mockOpenmrsFetch.mock.calls.map(([url]) => String(url)).filter((url) => url.includes('/visit?'));
    expect(visitUrls).toHaveLength(2);
    expect(visitUrls.every((url) => url.includes('location='))).toBe(true);
    expect(visitUrls.some((url) => url.includes('location=hospital-uuid'))).toBe(true);
    expect(visitUrls.some((url) => url.includes('location=upss-uuid'))).toBe(true);
    expect(visitUrls.some((url) => url.includes('location=casita-uuid'))).toBe(false);
  });
});

it('includes visits from later location and visit pages even when the server caps both page sizes', async () => {
  mockOpenmrsFetch.mockImplementation(async (url) => {
    const { pathname, searchParams } = new URL(String(url), 'https://example.invalid');
    const offset = Number(searchParams.get('startIndex'));
    if (pathname.endsWith('/location')) {
      if (!offset) return page([{ uuid: 'other-facility' }], true);
      expect(offset).toBe(1);
      return page([
        { uuid: 'ward', parentLocation: { uuid: 'hospital' } },
        {
          uuid: 'retired',
          retired: true,
          parentLocation: { uuid: 'hospital' },
        },
      ]);
    }
    expect(searchParams.has('fromStartDate')).toBe(false);
    expect(searchParams.get('includeInactive')).toBe('false');
    expect(searchParams.get('limit')).toBe('50');
    if (searchParams.get('location') === 'hospital') return page([{ uuid: 'visit-1' }]);
    expect(searchParams.get('location')).toBe('ward');
    if (!offset) return page([{ uuid: 'visit-1' }, { uuid: 'visit-2' }], true);
    expect(offset).toBe(2);
    return page([{ uuid: 'visit-3' }]);
  });

  const visits = await getFacilityActiveVisits('hospital');

  expect(visits.map((visit) => visit.uuid)).toEqual(['visit-1', 'visit-2', 'visit-3']);
  expect(mockOpenmrsFetch).toHaveBeenCalledTimes(5);
  for (const [, options] of mockOpenmrsFetch.mock.calls) {
    expect(options?.cache).toBe('no-store');
  }
});

it('does not treat missing location results as an empty list of wards', async () => {
  mockOpenmrsFetch
    .mockResolvedValueOnce({ ok: true, data: {} } as FetchResponse<unknown>)
    .mockResolvedValueOnce(page([]));
  await expect(getFacilityActiveVisits('hospital')).rejects.toThrow();
  expect(mockOpenmrsFetch).toHaveBeenCalledTimes(1);
});
