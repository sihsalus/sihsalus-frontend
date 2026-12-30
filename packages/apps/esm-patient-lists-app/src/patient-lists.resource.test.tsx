import { type FetchResponse, openmrsFetch } from '@openmrs/esm-framework';
import { act, renderHook, waitFor } from '@testing-library/react';
import { type PropsWithChildren } from 'react';
import { SWRConfig } from 'swr';
import { usePatientListMembers, usePatientLists } from './patient-lists.resource';

const mockOpenmrsFetch = vi.mocked(openmrsFetch);

const server = 'http://localhost/openmrs/ws/rest/v1/cohortm';
/** The size of a page is a setting of the server. In SIH Salus it is not the 50 that OpenMRS brings. */
const pageSize = 200;

const wrapper = ({ children }: PropsWithChildren) => (
  <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0, shouldRetryOnError: false }}>
    {children}
  </SWRConfig>
);

const makeLists = (total: number) =>
  Array.from({ length: total }, (_, index) => ({ uuid: `list-${index}`, name: `Synthetic list ${index}`, size: 1 }));

const makeMembers = (total: number) =>
  Array.from({ length: total }, (_, index) => ({
    uuid: `member-${index}`,
    startDate: '2026-11-15T14:00:00.000+0000',
    patient: {
      uuid: `patient-${index}`,
      identifiers: [],
      person: { display: `Synthetic patient ${index}`, gender: 'F' },
    },
  }));

/** Answers as the server does: one page, and the address of the next one if there is more. */
function respondInPages(resource: string, items: Array<object>, failFrom = Number.POSITIVE_INFINITY) {
  mockOpenmrsFetch.mockImplementation(async (url) => {
    const start = Number(new URL(String(url), 'http://localhost').searchParams.get('startIndex') ?? 0);
    if (start >= failFrom) {
      throw new Error('Synthetic failure of the server');
    }
    const next = start + pageSize;
    return {
      data: {
        results: items.slice(start, next),
        links: next < items.length ? [{ rel: 'next', uri: `${server}/${resource}?startIndex=${next}` }] : [],
      },
    } as unknown as FetchResponse;
  });
}

describe('usePatientLists', () => {
  it('reads every page once, whatever the size of the page in the server', async () => {
    respondInPages('cohort', makeLists(pageSize + 1));

    const { result } = renderHook(() => usePatientLists(), { wrapper });

    await waitFor(() => expect(result.current.patientLists).toHaveLength(pageSize + 1));
    expect(new Set(result.current.patientLists.map((list) => list.id)).size).toBe(pageSize + 1);
  });

  it('gives the error, and not some of the lists, when a later page fails', async () => {
    respondInPages('cohort', makeLists(pageSize + 1), pageSize);

    const { result } = renderHook(() => usePatientLists(), { wrapper });

    await waitFor(() => expect(result.current.error).toBeInstanceOf(Error));
    expect(result.current.patientLists).toEqual([]);
  });
});

describe('usePatientListMembers', () => {
  it('reads the patients that do not fit in the first page', async () => {
    respondInPages('cohortmember', makeMembers(pageSize + 1));

    const { result } = renderHook(() => usePatientListMembers('synthetic-list'), { wrapper });

    await waitFor(() => expect(result.current.listMembers).toHaveLength(pageSize + 1));
    expect(result.current.listMembers.at(-1)).toMatchObject({ name: `Synthetic patient ${pageSize}` });
    expect(result.current.isLoading).toBe(false);
  });

  it('is still loading while there are pages to read', async () => {
    respondInPages('cohortmember', makeMembers(pageSize + 1));
    const answer = mockOpenmrsFetch.getMockImplementation();
    let sendLastPage: () => void;
    const lastPage = new Promise<void>((resolve) => {
      sendLastPage = resolve;
    });
    mockOpenmrsFetch.mockImplementation(async (url) => {
      if (String(url).includes('startIndex')) {
        await lastPage;
      }
      return answer(url);
    });

    const { result } = renderHook(() => usePatientListMembers('synthetic-list'), { wrapper });

    await waitFor(() =>
      expect(mockOpenmrsFetch.mock.calls.some(([url]) => String(url).includes('startIndex'))).toBe(true),
    );
    expect(result.current.isLoading).toBe(true);

    await act(async () => sendLastPage());
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.listMembers).toHaveLength(pageSize + 1);
  });
});
