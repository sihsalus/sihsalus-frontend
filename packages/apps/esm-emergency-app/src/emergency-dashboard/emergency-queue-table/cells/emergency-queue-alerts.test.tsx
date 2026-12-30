import { useConfig } from '@openmrs/esm-framework';
import { render, screen } from '@testing-library/react';
import { mockConfig, mockQueueEntry } from '../../../../test-utils/queue-entry';
import type { Config } from '../../../config-schema';
import type { Stage } from '../../../utils/stage';
import { EmergencyQueueStatusCell } from './emergency-queue-status-cell.component';
import { EmergencyQueueWaitTimeCell } from './emergency-queue-wait-time-cell.component';

const { concepts } = mockConfig;

beforeEach(() => {
  vi.mocked(useConfig<Config>).mockReturnValue(mockConfig);
});

describe('EmergencyQueueWaitTimeCell', () => {
  function renderCell(minutesInEmergency: number, priorityUuid: string, stage: Stage = 'waitingAttention') {
    render(
      <EmergencyQueueWaitTimeCell queueEntry={mockQueueEntry('ANA', { minutesInEmergency, priorityUuid, stage })} />,
    );
  }

  it('shows how long ago the patient arrived', () => {
    renderCell(9, concepts.priorityIIConceptUuid);
    expect(screen.getByText('9 min')).toBeInTheDocument();
    expect(screen.queryByText(/Límite/)).not.toBeInTheDocument();
  });

  it.each([
    ['Prioridad II', 12, concepts.priorityIIConceptUuid, 'Límite: 10 min'],
    ['Prioridad III', 35, concepts.priorityIIIConceptUuid, 'Límite: 30 min'],
    ['Prioridad IV', 61, concepts.priorityIVConceptUuid, 'Límite: 1 h'],
    ['Prioridad I', 1, concepts.priorityIConceptUuid, 'Atención inmediata'],
  ])('warns that somebody in %s has waited too long', (_priority, minutes, priorityUuid, warning) => {
    renderCell(minutes, priorityUuid);
    expect(screen.getByText(warning)).toBeInTheDocument();
  });

  it('warns of a stay of more than 12 hours, even in the attention', () => {
    renderCell(800, concepts.priorityIIIConceptUuid, 'inAttention');
    expect(screen.getByText('13 h 20 min')).toBeInTheDocument();
    expect(screen.getByText('Límite: 12 h')).toBeInTheDocument();
  });
});

describe('EmergencyQueueStatusCell', () => {
  it.each<[Stage, string]>([
    ['waitingTriage', 'Espera triaje'],
    ['inTriage', 'En triaje'],
    ['waitingAttention', 'Espera atención'],
    ['inAttention', 'En atención'],
  ])('says where the patient is: %s', (stage, label) => {
    render(<EmergencyQueueStatusCell queueEntry={mockQueueEntry('ANA', { stage })} />);
    expect(screen.getByText(label)).toBeInTheDocument();
  });

  it('warns that whoever went straight to the attention has no triage', () => {
    render(<EmergencyQueueStatusCell queueEntry={mockQueueEntry('ANA', { stage: 'waitingAttention' })} />);
    expect(screen.getByText('Sin triaje')).toBeInTheDocument();
  });

  it('does not repeat it for whoever is in triage', () => {
    render(<EmergencyQueueStatusCell queueEntry={mockQueueEntry('ANA', { stage: 'inTriage' })} />);
    expect(screen.queryByText('Sin triaje')).not.toBeInTheDocument();
  });
});
