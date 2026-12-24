import { useConfig } from '@openmrs/esm-framework';
import { render, screen } from '@testing-library/react';
import { mockConfig, mockQueueEntry } from '../../../test-utils/queue-entry';
import type { Config } from '../../config-schema';
import { type EmergencyQueueEntry, useEmergencyQueueEntries } from '../../resources/emergency.resource';
import EmergencyAlerts from './emergency-alerts.component';

vi.mock('../../resources/emergency.resource', () => ({ useEmergencyQueueEntries: vi.fn() }));

const { emergencyConceptUuid, priorityIConceptUuid, priorityIIConceptUuid } = mockConfig.concepts;

function renderAlerts(queueEntries?: Array<EmergencyQueueEntry>) {
  vi.mocked(useEmergencyQueueEntries).mockReturnValue({ error: undefined, queueEntries });
  return render(<EmergencyAlerts />);
}

beforeEach(() => {
  vi.mocked(useConfig<Config>).mockReturnValue(mockConfig);
});

describe('EmergencyAlerts', () => {
  it('tells first who cannot wait and then who has waited too long', () => {
    renderAlerts([
      mockQueueEntry('ANA', { priorityUuid: emergencyConceptUuid }),
      mockQueueEntry('LUIS', { priorityUuid: priorityIConceptUuid, stage: 'waitingAttention' }),
      mockQueueEntry('ROSA', {
        minutesInEmergency: 12,
        priorityUuid: priorityIIConceptUuid,
        stage: 'waitingAttention',
      }),
    ]);

    expect(screen.getByText('2 pacientes necesitan atención inmediata.')).toBeInTheDocument();
    expect(screen.getByText('1 pacientes superaron el tiempo máximo de espera.')).toBeInTheDocument();
  });

  it('does not count whoever is being attended', () => {
    renderAlerts([
      mockQueueEntry('ANA', { priorityUuid: priorityIConceptUuid, stage: 'inAttention' }),
      mockQueueEntry('LUIS', { minutesInEmergency: 60, priorityUuid: priorityIIConceptUuid, stage: 'inAttention' }),
    ]);

    expect(screen.queryByText(/pacientes/)).not.toBeInTheDocument();
  });

  it('takes no room when nobody is late or the list is not read yet', () => {
    const { container, unmount } = renderAlerts([mockQueueEntry('ANA', { minutesInEmergency: 3 })]);
    expect(container).toBeEmptyDOMElement();
    unmount();

    expect(renderAlerts(undefined).container).toBeEmptyDOMElement();
  });
});
