import { openmrsFetch } from '@openmrs/esm-framework';
import { renderHook, waitFor } from '@testing-library/react';
import { createElement, type PropsWithChildren } from 'react';
import { SWRConfig } from 'swr';

import { useVisitDiagnoses } from './use-visit-diagnoses';

vi.mock('@openmrs/esm-framework', () => ({ openmrsFetch: vi.fn(), restBaseUrl: '/ws/rest/v1' }));

const mockOpenmrsFetch = vi.mocked(openmrsFetch);
const wrapper = ({ children }: PropsWithChildren) =>
  createElement(SWRConfig, { value: { provider: () => new Map() } }, children);

function respondWith(encounters: Array<unknown>) {
  mockOpenmrsFetch.mockResolvedValue({ data: { uuid: 'visit-uuid', encounters } } as never);
}

describe('useVisitDiagnoses', () => {
  beforeEach(() => {
    mockOpenmrsFetch.mockReset();
  });

  it('lists the principal diagnosis first and does not repeat names', async () => {
    respondWith([
      { uuid: 'triage', diagnoses: [{ uuid: 'a', display: 'Tos', rank: 2 }] },
      {
        uuid: 'consultation',
        diagnoses: [
          { uuid: 'b', display: 'Neumonía', rank: 1 },
          { uuid: 'c', display: 'Tos ', rank: 2 },
        ],
      },
    ]);

    const { result } = renderHook(() => useVisitDiagnoses('visit-uuid'), { wrapper });

    await waitFor(() => expect(result.current.diagnoses).toEqual(['Neumonía', 'Tos']));
    expect(mockOpenmrsFetch.mock.calls[0][0]).toContain('/visit/visit-uuid?');
  });

  it('ignores deleted diagnoses and encounters', async () => {
    respondWith([
      { uuid: 'deleted', voided: true, diagnoses: [{ uuid: 'a', display: 'Asma', rank: 1 }] },
      {
        uuid: 'current',
        diagnoses: [
          { uuid: 'b', display: 'Anemia', rank: 1, voided: true },
          { uuid: 'c', display: 'Fractura de radio', rank: 1 },
        ],
      },
    ]);

    const { result } = renderHook(() => useVisitDiagnoses('visit-uuid'), { wrapper });

    await waitFor(() => expect(result.current.diagnoses).toEqual(['Fractura de radio']));
  });

  it('asks for nothing without a visit', () => {
    const { result } = renderHook(() => useVisitDiagnoses(undefined), { wrapper });

    expect(result.current.diagnoses).toEqual([]);
    expect(mockOpenmrsFetch).not.toHaveBeenCalled();
  });
});
