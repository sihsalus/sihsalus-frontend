import { useConfig } from '@openmrs/esm-framework';
import { render, screen } from '@testing-library/react';

import { useCurrentPregnancy } from '../hooks/useCurrentPregnancy';
import { useDelivery } from '../hooks/useDelivery';
import { usePrenatalMeasurements } from '../hooks/usePrenatalMeasurements';
import MaternalEpisodeSummary from './maternal-episode-summary.component';

vi.mock('../hooks/useCurrentPregnancy', () => ({ useCurrentPregnancy: vi.fn() }));
vi.mock('../hooks/useDelivery', () => ({ useDelivery: vi.fn() }));
vi.mock('../hooks/usePrenatalMeasurements', () => ({ usePrenatalMeasurements: vi.fn() }));

const concepts = {
  lastMenstrualPeriodConceptUuid: 'last-period',
  lastMenstrualPeriodDoubtConceptUuid: 'doubt',
  yesConceptUuid: 'yes',
  dueDateConceptUuid: 'due-date',
};
const lastPeriod = { concept: { uuid: 'last-period' }, value: '2026-03-05T00:00:00.000+0000' };

function mockPregnancy(obs?: Array<{ concept: { uuid: string }; value: unknown }>, deliveryDate?: string) {
  vi.mocked(useCurrentPregnancy).mockReturnValue({
    currentPregnancyEncounter: obs ? { uuid: 'pregnancy', encounterDatetime: '2026-05-01T12:00:00Z', obs } : undefined,
    error: null,
    isLoading: false,
  } as ReturnType<typeof useCurrentPregnancy>);
  vi.mocked(useDelivery).mockReturnValue({ deliveryDate, error: null, isLoading: false });
}

const getFact = (name: string) => screen.getByText(name).closest('div')?.querySelector('dd')?.textContent;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-08-23T15:00:00Z'));
  vi.mocked(useConfig).mockReturnValue({ pregnancyEpisode: concepts });
  vi.mocked(usePrenatalMeasurements).mockReturnValue({
    data: [],
    error: null,
    isLoading: false,
  } as unknown as ReturnType<typeof usePrenatalMeasurements>);
});

afterEach(() => {
  vi.useRealTimers();
});

it('counts the weeks and the delivery date from the last menstrual period, and says so', () => {
  mockPregnancy([lastPeriod]);
  render(<MaternalEpisodeSummary patientUuid="synthetic-mother" />);

  expect(getFact('Last menstrual period')).toMatch(/^05.*Mar.*2026$/);
  expect(getFact('Gestational age today')).toBe('24 weeks and 3 daysCalculated from the last menstrual period');
  expect(getFact('Probable delivery date')).toMatch(/^10.*Dec.*2026Calculated from the last menstrual period$/);
});

it('prefers the recorded delivery date and warns about a doubtful period', () => {
  mockPregnancy([
    lastPeriod,
    { concept: { uuid: 'doubt' }, value: { uuid: 'yes', display: 'Sí' } },
    { concept: { uuid: 'due-date' }, value: '2026-12-15T00:00:00.000+0000' },
  ]);
  render(<MaternalEpisodeSummary patientUuid="synthetic-mother" />);

  expect(getFact('Last menstrual period')).toContain('Recorded as doubtful');
  expect(getFact('Probable delivery date')).toMatch(/^15.*Dec.*2026$/);
});

it('stops counting weeks once the pregnancy has ended', () => {
  mockPregnancy([lastPeriod], '2026-08-20T15:00:00Z');
  render(<MaternalEpisodeSummary patientUuid="synthetic-mother" />);

  expect(screen.queryByText('Gestational age today')).not.toBeInTheDocument();
  expect(getFact('End of the pregnancy')).toMatch(/20.*Aug.*2026/);
});

it('does not invent dates without a recorded pregnancy', () => {
  mockPregnancy();
  render(<MaternalEpisodeSummary patientUuid="synthetic-mother" />);

  expect(screen.getByText('No current pregnancy recorded')).toBeInTheDocument();
  expect(screen.queryByText('Probable delivery date')).not.toBeInTheDocument();
});
