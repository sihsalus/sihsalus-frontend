import { getDefaultsFromConfigSchema, useConfig } from '@openmrs/esm-framework';
import { render, screen } from '@testing-library/react';
import { type Config, configSchema } from '../../../config-schema';
import type { EmergencyQueueEntry } from '../../../resources/emergency.resource';
import { EmergencyQueueStatusCell } from './emergency-queue-status-cell.component';
import { EmergencyQueueWaitTimeCell } from './emergency-queue-wait-time-cell.component';

const config = getDefaultsFromConfigSchema(configSchema) as Config;
const { concepts, emergencyAttentionQueueUuid, emergencyTriageQueueUuid, queueStatuses } = config;

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
const getEntry = (minutesSinceArrival: number, priorityUuid: string, changes = {}) =>
  ({
    uuid: 'queue-entry',
    patient: { uuid: 'patient', display: 'Synthetic patient' },
    visit: {
      uuid: 'visit',
      visitType: { uuid: config.emergencyVisitTypeUuid },
      startDatetime: minutesAgo(minutesSinceArrival),
      encounters: [],
    },
    queue: { uuid: emergencyAttentionQueueUuid },
    status: { uuid: queueStatuses.waitingUuid, display: 'Esperando' },
    priority: { uuid: priorityUuid },
    startedAt: minutesAgo(0),
    ...changes,
  }) as unknown as EmergencyQueueEntry;

beforeEach(() => {
  vi.mocked(useConfig<Config>).mockReturnValue(config);
});

describe('EmergencyQueueWaitTimeCell', () => {
  it('shows how long ago the patient arrived', () => {
    render(<EmergencyQueueWaitTimeCell queueEntry={getEntry(9, concepts.priorityIIConceptUuid)} />);
    expect(screen.getByText('9 min')).toBeInTheDocument();
    expect(screen.queryByText(/Límite/)).not.toBeInTheDocument();
  });

  it.each([
    ['Prioridad II', 12, concepts.priorityIIConceptUuid, 'Límite: 10 min'],
    ['Prioridad III', 25, concepts.priorityIIIConceptUuid, 'Límite: 20 min'],
    ['Prioridad I', 1, concepts.priorityIConceptUuid, 'Atención inmediata'],
  ])('warns that somebody in %s has waited too long', (_priority, minutes, priorityUuid, warning) => {
    render(<EmergencyQueueWaitTimeCell queueEntry={getEntry(minutes, priorityUuid)} />);
    expect(screen.getByText(warning)).toBeInTheDocument();
  });

  it('warns of a stay of more than 12 hours, even in the attention', () => {
    const status = { uuid: queueStatuses.inServiceUuid, display: 'Atendiéndose' };
    render(<EmergencyQueueWaitTimeCell queueEntry={getEntry(800, concepts.priorityIIIConceptUuid, { status })} />);
    expect(screen.getByText('13 h 20 min')).toBeInTheDocument();
    expect(screen.getByText('Límite: 12 h')).toBeInTheDocument();
  });
});

describe('EmergencyQueueStatusCell', () => {
  it('warns that whoever went straight to the attention has no triage', () => {
    render(<EmergencyQueueStatusCell queueEntry={getEntry(5, concepts.priorityIConceptUuid)} />);
    expect(screen.getByText('Esperando')).toBeInTheDocument();
    expect(screen.getByText('Sin triaje')).toBeInTheDocument();
  });

  it('does not repeat it in the triage queue, where everybody waits for triage', () => {
    const queue = { uuid: emergencyTriageQueueUuid };
    render(<EmergencyQueueStatusCell queueEntry={getEntry(5, concepts.urgencyConceptUuid, { queue })} />);
    expect(screen.queryByText('Sin triaje')).not.toBeInTheDocument();
  });
});
