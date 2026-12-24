import { useConfig } from '@openmrs/esm-framework';
import { render, screen, within } from '@testing-library/react';
import { mockConfig, mockQueueEntry } from '../../../test-utils/queue-entry';
import type { Config } from '../../config-schema';
import { type EmergencyQueueEntry, useEmergencyQueueEntries } from '../../resources/emergency.resource';
import EmergencySummary from './emergency-summary.component';

vi.mock('../../resources/emergency.resource', () => ({ useEmergencyQueueEntries: vi.fn() }));

const { priorityIConceptUuid, priorityIIConceptUuid, priorityIIIConceptUuid } = mockConfig.concepts;

function renderSummary(queueEntries?: Array<EmergencyQueueEntry>, error?: Error) {
  vi.mocked(useEmergencyQueueEntries).mockReturnValue({ error, queueEntries });
  render(<EmergencySummary />);
}

/** What the group of a priority, or of triage, says about its patients. */
function getGroup(name: string) {
  const group = screen.getAllByRole('listitem').find((item) => within(item).queryByText(name));
  return within(group);
}

beforeEach(() => {
  vi.mocked(useConfig<Config>).mockReturnValue(mockConfig);
});

describe('EmergencySummary', () => {
  it('counts the patients of triage and of each priority, and tells the longest wait', () => {
    renderSummary([
      mockQueueEntry('ANA', { minutesInEmergency: 3 }),
      mockQueueEntry('LUIS', { minutesInEmergency: 8, stage: 'inTriage' }),
      mockQueueEntry('ROSA', {
        minutesInEmergency: 74,
        priorityUuid: priorityIIConceptUuid,
        stage: 'waitingAttention',
      }),
    ]);

    expect(screen.getAllByRole('listitem')).toHaveLength(5);
    expect(getGroup('Triaje').getByText('2')).toBeInTheDocument();
    expect(getGroup('Triaje').getByText('Mayor espera: 8 min')).toBeInTheDocument();
    expect(getGroup('Prioridad II').getByText('1')).toBeInTheDocument();
    expect(getGroup('Prioridad II').getByText('Mayor espera: 1 h 14 min')).toBeInTheDocument();
    expect(getGroup('Prioridad III').getByText('0')).toBeInTheDocument();
    expect(getGroup('Prioridad III').getByText('Nadie en espera')).toBeInTheDocument();
  });

  it('points out, not only with a color, the groups where somebody has waited too long', () => {
    renderSummary([
      mockQueueEntry('ANA', { minutesInEmergency: 9, priorityUuid: priorityIIConceptUuid, stage: 'waitingAttention' }),
      mockQueueEntry('LUIS', {
        minutesInEmergency: 21,
        priorityUuid: priorityIIIConceptUuid,
        stage: 'waitingAttention',
      }),
    ]);

    expect(getGroup('Prioridad III').getByLabelText('Fuera del tiempo límite')).toBeInTheDocument();
    expect(getGroup('Prioridad II').queryByLabelText('Fuera del tiempo límite')).not.toBeInTheDocument();
  });

  it('counts whoever is being attended, who does not wait any more', () => {
    renderSummary([
      mockQueueEntry('ANA', { minutesInEmergency: 90, priorityUuid: priorityIConceptUuid, stage: 'inAttention' }),
    ]);

    expect(getGroup('Prioridad I').getByText('1')).toBeInTheDocument();
    expect(getGroup('Prioridad I').getByText('Nadie en espera')).toBeInTheDocument();
  });

  it('does not take the general queue for Priority IV, which shares a concept with it', () => {
    renderSummary([
      mockQueueEntry('ANA', {
        priorityUuid: mockConfig.concepts.priorityIVConceptUuid,
        queue: { uuid: 'general-queue', display: 'Cola de Emergencia' },
      }),
    ]);

    expect(getGroup('Triaje').getByText('1')).toBeInTheDocument();
    expect(getGroup('Prioridad IV').getByText('0')).toBeInTheDocument();
  });

  it('does not say that there is nobody before reading the list', () => {
    renderSummary(undefined);
    expect(screen.getAllByRole('listitem')).toHaveLength(5);
    expect(screen.queryByText('0')).not.toBeInTheDocument();
  });

  it('leaves the error to the list of patients', () => {
    renderSummary(undefined, new Error('synthetic failure'));
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });
});
