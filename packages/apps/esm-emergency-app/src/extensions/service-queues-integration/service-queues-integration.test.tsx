import { useConfig } from '@openmrs/esm-framework';
import { render } from '@testing-library/react';
import { mockConfig, mockQueueEntry } from '../../../test-utils/queue-entry';
import type { Config } from '../../config-schema';
import { useEmergencyQueueEntries } from '../../resources/emergency.resource';
import { useServiceQueuesFilters, useServiceQueuesLocationAndName } from '../../utils/service-queues-integration';
import EmergencyAlertsExtension from './emergency-alerts.extension';
import EmergencyQueueTableExtension from './emergency-queue-table.extension';
import EmergencySummaryExtension from './emergency-summary.extension';

vi.mock('../../resources/emergency.resource', async () => ({
  ...(await vi.importActual('../../resources/emergency.resource')),
  useEmergencyQueueEntries: vi.fn(),
}));
vi.mock('../../utils/service-queues-integration', () => ({
  useEmergencyUiActiveClaim: vi.fn(),
  useServiceQueuesFilters: vi.fn(),
  useServiceQueuesLocationAndName: vi.fn(),
}));

const mockUseQueueEntries = vi.mocked(useEmergencyQueueEntries);

function chooseLocation(locationUuid: string) {
  const filters = { locationUuid, serviceUuid: 'service', statusUuid: 'status' };
  vi.mocked(useServiceQueuesFilters).mockReturnValue(filters);
  vi.mocked(useServiceQueuesLocationAndName).mockReturnValue({ locationUuid });
  return filters;
}

beforeEach(() => {
  vi.mocked(useConfig<Config>).mockReturnValue(mockConfig);
  const patient = mockQueueEntry('ANA', { priorityUuid: mockConfig.concepts.emergencyConceptUuid });
  mockUseQueueEntries.mockReturnValue({ error: undefined, queueEntries: [patient] });
});

describe.each([
  ['alerts', EmergencyAlertsExtension],
  ['summary', EmergencySummaryExtension],
  ['list', EmergencyQueueTableExtension],
])('the emergency %s in Colas de servicio', (_piece, Extension) => {
  it('follows the filters that the user has chosen there', () => {
    const filters = chooseLocation(mockConfig.upssEmergencyLocationUuid);
    const { container } = render(<Extension />);
    expect(container).not.toBeEmptyDOMElement();
    expect(mockUseQueueEntries).toHaveBeenCalledWith(filters);
  });

  it('is not there for another service', () => {
    chooseLocation('another-location');
    const { container } = render(<Extension />);
    expect(container).toBeEmptyDOMElement();
    expect(mockUseQueueEntries).not.toHaveBeenCalled();
  });
});
