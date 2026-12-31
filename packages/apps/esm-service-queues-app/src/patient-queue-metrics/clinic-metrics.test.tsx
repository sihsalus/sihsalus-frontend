import {
  type FetchResponse,
  getDefaultsFromConfigSchema,
  openmrsFetch,
  useConfig,
  useLocations,
  useSession,
} from '@openmrs/esm-framework';
import { render, screen } from '@testing-library/react';
import { mockLocations, mockMetrics, mockQueues, mockSession } from 'test-utils';

import { type ConfigObject, configSchema } from '../config-schema';

import ClinicMetrics from './clinic-metrics.component';
import { useActiveVisits, useAverageWaitTime } from './clinic-metrics.resource';

const mockOpenmrsFetch = vi.mocked(openmrsFetch);
const mockUseConfig = vi.mocked(useConfig<ConfigObject>);
const mockUseLocations = vi.mocked(useLocations);
const mockUseSession = vi.mocked(useSession);
const mockUseAverageWaitTime = vi.mocked(useAverageWaitTime);

vi.mock('./queue-metrics.resource', async () => ({
  ...(await vi.importActual('./queue-metrics.resource')),
  useServiceMetricsCount: vi.fn().mockReturnValue({ serviceCount: 5 }),
}));

vi.mock('../hooks/useQueues', async () => {
  return {
    useQueues: vi.fn().mockReturnValue({ queues: mockQueues, isLoading: false }),
  };
});

vi.mock('./clinic-metrics.resource', async () => ({
  ...(await vi.importActual('./clinic-metrics.resource')),
  useActiveVisits: vi.fn(),
  useAverageWaitTime: vi.fn().mockReturnValue({ waitTime: mockMetrics.waitTime }),
}));

describe('Clinic metrics', () => {
  beforeEach(() => {
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
    });
    mockUseLocations.mockReturnValue(mockLocations.data.results);
    mockUseSession.mockReturnValue(mockSession.data);
    vi.mocked(useActiveVisits).mockReturnValue({
      activeVisitsCount: mockMetrics.activeVisitsCount,
      error: undefined,
      isLoading: false,
      isValidating: false,
    });
  });

  it('renders a dashboard outlining metrics from the outpatient clinic', async () => {
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
      visitQueueNumberAttributeUuid: 'c61ce16f-272a-41e7-9924-4c555d0932c5',
    });

    mockOpenmrsFetch.mockResolvedValue({ data: mockMetrics } as unknown as FetchResponse);

    render(<ClinicMetrics />);

    await screen.findByText(/Checked in patients/i);
    expect(screen.getByText(/100/i)).toBeInTheDocument();
    expect(screen.getAllByText(/patient list/i));
    expect(screen.getByText(/Average wait time today/i)).toBeInTheDocument();
    expect(screen.getByText(/minutes/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /call display/i })).toBeInTheDocument();
    expect(screen.getByText(/69/i)).toBeInTheDocument();
    expect(mockUseAverageWaitTime.mock.lastCall?.[1]).toBe(
      getDefaultsFromConfigSchema(configSchema).concepts.defaultStatusConceptUuid,
    );
  });

  it('hides the previous check-in count and offers a safe notice if refresh fails', () => {
    vi.mocked(useActiveVisits).mockReturnValue({
      activeVisitsCount: 123,
      error: new Error('private server response'),
      isLoading: false,
      isValidating: false,
    });
    render(<ClinicMetrics />);
    expect(screen.queryByText('123')).not.toBeInTheDocument();
    expect(screen.getByText('--')).toBeInTheDocument();
    expect(screen.getByText('Queue metrics could not be loaded')).toBeInTheDocument();
    expect(screen.queryByText(/private server response/)).not.toBeInTheDocument();
  });

  it('rounds average minutes in the clinic dashboard', () => {
    mockUseAverageWaitTime.mockReturnValue({ waitTime: { averageWaitTime: '8712.685714285713' } } as never);
    render(<ClinicMetrics />);
    expect(screen.getByText('8,712.7')).toBeInTheDocument();
    expect(screen.queryByText('8712.685714285713')).not.toBeInTheDocument();
  });
});
