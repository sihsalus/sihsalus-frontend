import { openmrsFetch, useConfig } from '@openmrs/esm-framework';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { PropsWithChildren } from 'react';
import { SWRConfig } from 'swr';

import { useCurrentPregnancy } from './useCurrentPregnancy';
import { useImmediatePostpartumControls, usePrenatalControls } from './useRecordedControls';

vi.mock('@openmrs/esm-framework', async (original) => ({
  ...(await original<typeof import('@openmrs/esm-framework')>()),
  useOpenmrsFetchAll: (await import('../../../../libs/esm-react-utils/src/useOpenmrsFetchAll')).useOpenmrsFetchAll,
}));
vi.mock('./useCurrentPregnancy', () => ({ useCurrentPregnancy: vi.fn() }));

type ApiResponse = Awaited<ReturnType<typeof openmrsFetch>>;
const response = (results: unknown[], next?: string) =>
  ({ data: { results, links: next ? [{ rel: 'next', uri: next }] : [] } }) as ApiResponse;
const first = {
  uuid: 'synthetic-prenatal-first',
  encounterDatetime: '2026-06-01T12:00:00Z',
  form: { uuid: 'synthetic-prenatal-form' },
  obs: [],
};
const second = { ...first, uuid: 'synthetic-prenatal-second', encounterDatetime: '2026-07-01T12:00:00Z' };
const old = { ...first, uuid: 'synthetic-old', encounterDatetime: '2024-01-01T12:00:00Z' };
const nextPage = 'https://example.test/openmrs/ws/rest/v1/encounter?startIndex=100';
const wrapper = ({ children }: PropsWithChildren) => (
  <SWRConfig value={{ provider: () => new Map(), shouldRetryOnError: false, dedupingInterval: 0 }}>
    {children}
  </SWRConfig>
);

function mockPregnancy(pregnancyStartDate?: string) {
  vi.mocked(useCurrentPregnancy).mockReturnValue({
    pregnancyStartDate,
    isLoading: false,
    error: null,
  } as ReturnType<typeof useCurrentPregnancy>);
}

beforeEach(() => {
  vi.mocked(useConfig).mockReturnValue({
    encounterTypes: { prenatalControl: 'synthetic-prenatal-type', hospitalization: 'synthetic-hospital-type' },
    formsList: {
      atencionPrenatal: 'synthetic-prenatal-form',
      immediatePostpartumPeriod: 'synthetic-immediate-form',
      SummaryOfLaborAndPostpartum: 'synthetic-delivery-summary',
    },
    immediatePostpartum: { groupConceptUuid: 'synthetic-control', timeConceptUuid: 'synthetic-time' },
  });
  mockPregnancy('2026-01-01');
});

it('waits for every page before showing prenatal controls and leaves out other pregnancies', async () => {
  let finish!: (value: ApiResponse) => void;
  const pending = new Promise<ApiResponse>((resolve) => {
    finish = resolve;
  });
  vi.mocked(openmrsFetch).mockImplementation(async (url) =>
    String(url).includes('startIndex=100') ? pending : response([second, old], nextPage),
  );
  const { result } = renderHook(() => usePrenatalControls('synthetic-mother'), { wrapper });
  await waitFor(() =>
    expect(vi.mocked(openmrsFetch).mock.calls.some(([url]) => String(url).includes('startIndex=100'))).toBe(true),
  );
  expect(result.current.controls).toEqual([]);
  expect(result.current.isLoading).toBe(true);
  await act(async () => finish(response([first])));
  await waitFor(() => expect(result.current.isLoading).toBe(false));
  expect(result.current.controls.map(({ id }) => id)).toEqual([first.uuid, second.uuid]);
  expect(result.current.hasPregnancyRecord).toBe(true);
});

it('does not take an incomplete history for one without controls', async () => {
  const failure = new Error('Synthetic pagination failure');
  vi.mocked(openmrsFetch).mockImplementation(async (url) => {
    if (String(url).includes('startIndex=100')) throw failure;
    return response([first], nextPage);
  });
  const { result } = renderHook(() => usePrenatalControls('synthetic-mother'), { wrapper });
  await waitFor(() => expect(result.current.error).toBe(failure));
  expect(result.current.controls).toEqual([]);
});

it('returns every control when no pregnancy is recorded, and says so', async () => {
  mockPregnancy(undefined);
  vi.mocked(openmrsFetch).mockResolvedValue(response([second, old]));
  const { result } = renderHook(() => usePrenatalControls('synthetic-mother'), { wrapper });
  await waitFor(() => expect(result.current.controls).toHaveLength(2));
  expect(result.current.controls[0].id).toBe(old.uuid);
  expect(result.current.hasPregnancyRecord).toBe(false);
});

it('reads the immediate postpartum of both forms, one control for each group and with its own time', async () => {
  const group = (uuid: string, value?: string) => ({
    uuid,
    concept: { uuid: 'synthetic-control' },
    groupMembers: value ? [{ uuid: `${uuid}-time`, concept: { uuid: 'synthetic-time' }, value }] : [],
  });
  vi.mocked(openmrsFetch).mockImplementation(async (url) =>
    String(url).includes('encounterType=synthetic-hospital-type')
      ? response([
          {
            uuid: 'synthetic-summary',
            encounterDatetime: '2026-09-02T08:00:00Z',
            form: { name: 'synthetic-delivery-summary' },
            obs: [
              group('synthetic-second', '2026-09-01T10:30:00.000+0000'),
              group('synthetic-first', '2026-09-01T10:15:00.000+0000'),
              { uuid: 'synthetic-other-answer', concept: { uuid: 'synthetic-weight' }, value: 60 },
            ],
          },
        ])
      : response([
          {
            uuid: 'synthetic-immediate',
            encounterDatetime: '2026-09-01T11:00:00Z',
            form: { name: 'synthetic-immediate-form' },
            obs: [group('synthetic-third')],
          },
        ]),
  );
  const { result } = renderHook(() => useImmediatePostpartumControls('synthetic-mother'), { wrapper });
  await waitFor(() => expect(result.current.controls).toHaveLength(3));
  expect(result.current.controls.map(({ id }) => id)).toEqual([
    'synthetic-first',
    'synthetic-second',
    'synthetic-third',
  ]);
  expect(result.current.controls[2].date).toBe('2026-09-01T11:00:00Z');
});
