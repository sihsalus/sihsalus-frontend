import { openmrsFetch, useConfig, usePatient } from '@openmrs/esm-framework';
import { renderHook, waitFor } from '@testing-library/react';
import type { PropsWithChildren } from 'react';
import { SWRConfig } from 'swr';
import { configSchema } from '../config-schema';
import { useAnemiaScreening } from './useAnemiaScreening';
import { useDevelopmentScreenings } from './useDevelopmentScreenings';

const stimulation = configSchema.earlyStimulation._default;
const anemia = configSchema.anemiaScreening._default;
const [ediGreen] = stimulation.expectedResultConceptUuids;
const wrapper = ({ children }: PropsWithChildren) => (
  <SWRConfig value={{ provider: () => new Map(), shouldRetryOnError: false }}>{children}</SWRConfig>
);
const result = (concept: string, obsDatetime: string, uuid: string, display: string) => ({
  uuid: `synthetic-${concept}-${obsDatetime}`,
  concept: { uuid: concept },
  value: { uuid, display },
  obsDatetime,
});

function respondWith(results: unknown[]) {
  vi.mocked(openmrsFetch).mockResolvedValue({ data: { results } } as Awaited<ReturnType<typeof openmrsFetch>>);
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(useConfig).mockReturnValue({ earlyStimulation: stimulation, anemiaScreening: anemia });
  vi.mocked(usePatient).mockReturnValue({ patient: undefined } as ReturnType<typeof usePatient>);
});

it('keeps the newest result of each development test, whatever the response order', async () => {
  respondWith([
    result(stimulation.ediResultConceptUuid, '2026-06-01T12:00:00Z', 'synthetic-red', 'Riesgo de retraso (rojo)'),
    result(stimulation.huancaResultConceptUuid, '2026-07-01T12:00:00Z', 'synthetic-delay', 'Retraso'),
    result(stimulation.ediResultConceptUuid, '2026-09-01T12:00:00Z', ediGreen, 'Desarrollo normal (verde)'),
  ]);
  const { result: hook } = renderHook(() => useDevelopmentScreenings('synthetic-child'), { wrapper });
  await waitFor(() => expect(hook.current.isLoading).toBe(false));
  expect(hook.current.results).toEqual({
    edi: { display: 'Desarrollo normal (verde)', date: '01/09/2026', needsAttention: false },
    huanca: { display: 'Retraso', date: '01/07/2026', needsAttention: true },
  });
  const url = new URL(String(vi.mocked(openmrsFetch).mock.calls[0][0]), 'http://localhost');
  expect(url.searchParams.get('patient')).toBe('synthetic-child');
  expect(url.searchParams.get('concepts')?.split(',')).toHaveLength(4);
});

it('reports no result instead of a normal one when nothing is recorded', async () => {
  respondWith([]);
  const { result: hook } = renderHook(() => useDevelopmentScreenings('synthetic-child'), { wrapper });
  await waitFor(() => expect(hook.current.isLoading).toBe(false));
  expect(hook.current.results).toEqual({});
});

it.each([
  ['anemia', 'synthetic-mild', 'Anemia leve', true],
  ['no anemia', anemia.noAnemiaConceptUuid, 'Sin anemia', false],
])('reads the classification saved with the last hemoglobin: %s', async (_name, uuid, display, needsAttention) => {
  respondWith([
    {
      value: 10.4,
      obsDatetime: '2026-10-02T14:00:00Z',
      encounter: {
        obs: [
          {
            voided: true,
            concept: { uuid: anemia.classificationConceptUuid },
            value: { uuid: 'old', display: 'Otra' },
          },
          { voided: false, concept: { uuid: anemia.classificationConceptUuid }, value: { uuid, display } },
        ],
      },
    },
  ]);
  const { result: hook } = renderHook(() => useAnemiaScreening('synthetic-child'), { wrapper });
  await waitFor(() => expect(hook.current.lastHb).toBe(10.4));
  expect(hook.current.classification).toEqual({ display, needsAttention });
});

it('does not borrow a classification when the last hemoglobin has none', async () => {
  respondWith([{ value: 10.4, obsDatetime: '2026-10-02T14:00:00Z', encounter: { obs: [] } }]);
  const { result: hook } = renderHook(() => useAnemiaScreening('synthetic-child'), { wrapper });
  await waitFor(() => expect(hook.current.lastHb).toBe(10.4));
  expect(hook.current.classification).toBeNull();
});
