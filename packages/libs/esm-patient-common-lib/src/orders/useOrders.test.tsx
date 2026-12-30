import { type FetchResponse, openmrsFetch } from '@openmrs/esm-framework';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { SWRConfig } from 'swr';

import type { Order } from './types';
import { usePatientOrders } from './useOrders';

vi.mock('@openmrs/esm-framework', async () => ({
  ...(await vi.importActual('@openmrs/esm-framework')),
  openmrsFetch: vi.fn(),
}));

const mockOpenmrsFetch = vi.mocked(openmrsFetch);
const wrapper = ({ children }: { children: ReactNode }) => (
  <SWRConfig value={{ provider: () => new Map(), shouldRetryOnError: false }}>{children}</SWRConfig>
);
const getOrder = (uuid: string, dateActivated: string) => ({ uuid, dateActivated }) as Order;
const respondWith = (results: Array<Order>, hasNext: boolean) =>
  mockOpenmrsFetch.mockResolvedValueOnce({
    data: { results, links: hasNext ? [{ rel: 'next' }] : [] },
    ok: true,
  } as FetchResponse);

beforeEach(() => {
  mockOpenmrsFetch.mockReset();
});

it('reads every page, because the server leaves the newest orders for the last one', async () => {
  respondWith(
    [getOrder('oldest', '2024-01-10T08:00:00.000-0500'), getOrder('older', '2025-03-02T08:00:00.000-0500')],
    true,
  );
  respondWith([getOrder('newest', '2026-12-23T08:00:00.000-0500')], false);

  const { result } = renderHook(() => usePatientOrders('patient-uuid', 'care-setting-uuid'), { wrapper });

  await waitFor(() => expect(result.current.data?.map(({ uuid }) => uuid)).toEqual(['newest', 'older', 'oldest']));
  expect(mockOpenmrsFetch.mock.calls.map(([url]) => url)).toEqual([
    expect.stringMatching(/\/order\?patient=patient-uuid&careSetting=care-setting-uuid&v=full&status=any$/),
    expect.stringMatching(/&startIndex=2$/),
  ]);
});

it.each([
  { patientUuid: '', careSettingUuid: 'care-setting-uuid' },
  { patientUuid: 'patient-uuid', careSettingUuid: undefined },
])(
  'reads nothing for patient "$patientUuid" and care setting "$careSettingUuid"',
  ({ patientUuid, careSettingUuid }) => {
    renderHook(() => usePatientOrders(patientUuid, careSettingUuid), { wrapper });

    expect(mockOpenmrsFetch).not.toHaveBeenCalled();
  },
);
