import { type FetchResponse, openmrsFetch, type Visit } from '@openmrs/esm-framework';

import { getAllActiveVisits } from './useTodaysVisits';

const mockOpenmrsFetch = vi.mocked(openmrsFetch);

describe('getAllActiveVisits', () => {
  beforeEach(() => {
    mockOpenmrsFetch.mockReset();
  });

  it('paginates until every active visit is loaded', async () => {
    const firstPage = Array.from({ length: 100 }, (_, index) => ({ uuid: `visit-${index}` }) as Visit);
    const lastVisit = { uuid: 'visit-100' } as Visit;
    mockOpenmrsFetch
      .mockResolvedValueOnce({ ok: true, data: { results: firstPage } } as unknown as FetchResponse)
      .mockResolvedValueOnce({ ok: true, data: { results: [lastVisit] } } as unknown as FetchResponse);

    await expect(getAllActiveVisits()).resolves.toEqual([...firstPage, lastVisit]);
    expect(mockOpenmrsFetch).toHaveBeenCalledTimes(2);
    expect(mockOpenmrsFetch.mock.calls[0][0]).toContain('startIndex=0');
    expect(mockOpenmrsFetch.mock.calls[1][0]).toContain('startIndex=100');
    expect(mockOpenmrsFetch.mock.calls.map(([, options]) => options?.cache)).toEqual(['no-store', 'no-store']);
  });

  it('never substitutes a downloaded empty result when the second page is offline', async () => {
    mockOpenmrsFetch
      .mockResolvedValueOnce({
        ok: true,
        data: { results: [{ uuid: 'first' }], links: [{ rel: 'next', uri: '/visit?startIndex=100' }] },
      } as unknown as FetchResponse)
      .mockImplementationOnce(async (_, options) => {
        if (options?.cache === 'no-store') throw new Error('Offline');
        return { ok: true, data: { results: [] } } as unknown as FetchResponse;
      });

    await expect(getAllActiveVisits()).rejects.toThrow('Offline');
    expect(mockOpenmrsFetch).toHaveBeenCalledTimes(2);
  });

  it('uses the next offset supplied by OpenMRS when some results are not visible', async () => {
    mockOpenmrsFetch
      .mockResolvedValueOnce({
        ok: true,
        data: {
          results: [{ uuid: 'visit-1' }],
          links: [{ rel: 'next', uri: 'https://other.example/visit?includeInactive=true&startIndex=100' }],
        },
      } as unknown as FetchResponse)
      .mockResolvedValueOnce({ ok: true, data: { results: [{ uuid: 'visit-101' }] } } as unknown as FetchResponse);

    await expect(getAllActiveVisits()).resolves.toEqual([{ uuid: 'visit-1' }, { uuid: 'visit-101' }]);
    const next = new URL(String(mockOpenmrsFetch.mock.calls[1][0]), 'https://openmrs.test');
    expect(next.hostname).not.toBe('other.example');
    expect(next.searchParams.getAll('startIndex')).toEqual(['100']);
    expect(next.searchParams.get('includeInactive')).toBe('false');
    expect(next.searchParams.get('includeParentLocations')).toBe('true');
  });

  it('rejects missing results instead of asserting there are no active visits', async () => {
    mockOpenmrsFetch.mockResolvedValueOnce({ ok: true, data: {} } as unknown as FetchResponse);
    await expect(getAllActiveVisits()).rejects.toThrow();
  });

  it('requests only the fields required to match active visits and appointment links', async () => {
    mockOpenmrsFetch.mockResolvedValueOnce({ ok: true, data: { results: [] } } as unknown as FetchResponse);

    await getAllActiveVisits();

    const requestUrl = new URL(String(mockOpenmrsFetch.mock.calls[0][0]), 'https://openmrs.test');
    expect(requestUrl.searchParams.get('v')).toBe(
      'custom:(uuid,patient:(uuid),startDatetime,stopDatetime,attributes:(value,attributeType:(uuid)))',
    );
    expect(requestUrl.searchParams.get('includeInactive')).toBe('false');
    expect(requestUrl.searchParams.get('limit')).toBe('100');
  });

  it('rejects an incomplete list if the server repeats a full page', async () => {
    const repeatedPage = Array.from({ length: 100 }, (_, index) => ({ uuid: `visit-${index}` }) as Visit);
    mockOpenmrsFetch.mockResolvedValue({ ok: true, data: { results: repeatedPage } } as unknown as FetchResponse);

    await expect(getAllActiveVisits()).rejects.toThrow('pagination did not advance');
    expect(mockOpenmrsFetch).toHaveBeenCalledTimes(2);
  });
});
