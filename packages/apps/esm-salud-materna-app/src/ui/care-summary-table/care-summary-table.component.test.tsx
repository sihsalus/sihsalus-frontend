import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import CareSummaryTable from './care-summary-table.component';

const launchForm = vi.hoisted(() => vi.fn());

vi.mock('@openmrs/esm-patient-common-lib', async (original) => ({
  ...(await original<typeof import('@openmrs/esm-patient-common-lib')>()),
  useVisitOrOfflineVisit: () => ({ currentVisit: null }),
  ErrorState: ({ headerTitle }: { headerTitle: string }) => <div role="alert">Unable to load {headerTitle}</div>,
  EmptyState: () => <div>Confirmed empty history</div>,
}));
vi.mock('@sihsalus/esm-rbac', () => ({
  RequirePrivilege: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('../../hooks/useMaternalFormLauncher', () => ({
  useMaternalFormIdentifierLauncher: () => ({ launchForm }),
}));

const answer = (concept: string, display: string, value: unknown) => ({
  uuid: `${concept}-${display}`,
  concept: { uuid: concept, display: concept },
  display: `${concept}: ${display}`,
  value,
});

const props = {
  controls: [],
  editPrivilege: 'synthetic-edit',
  emptyStateText: 'No controls',
  error: null,
  formUuid: 'synthetic-form',
  hasPregnancyRecord: true,
  isLoading: false,
  isValidating: false,
  mutate: vi.fn(),
  patientUuid: 'synthetic-mother',
  title: 'Prenatal controls',
  rows: [
    { id: 'pressure', label: 'Blood pressure', concepts: ['systolic', 'diastolic'] },
    { id: 'weight', label: 'Weight', concepts: ['weight'] },
    { id: 'counseling', label: 'Counseling', concepts: ['counseling'] },
    { id: 'next', label: 'Next appointment', concepts: ['next'] },
    { id: 'edema', label: 'Edema', concepts: ['edema'] },
  ],
};

const getAnswers = (label: string) => {
  const row = screen.getByRole('rowheader', { name: label }).closest('tr') as HTMLElement;
  return within(row)
    .getAllByRole('cell')
    .map(({ textContent }) => textContent);
};

it('shows a failed history as an error rather than an empty editable record', () => {
  render(<CareSummaryTable {...props} error={new Error('synthetic failure')} />);
  expect(screen.getByRole('alert')).toBeVisible();
  expect(screen.queryByText('Confirmed empty history')).not.toBeInTheDocument();
});

it('waits for initial history instead of offering to create a duplicate', () => {
  render(<CareSummaryTable {...props} isLoading />);
  expect(screen.getByRole('progressbar')).toBeVisible();
  expect(screen.queryByText('Confirmed empty history')).not.toBeInTheDocument();
});

it('reads the answers by their concept, whatever the server calls them', () => {
  render(
    <CareSummaryTable
      {...props}
      controls={[
        {
          id: 'first',
          date: '2026-06-01T15:00:00Z',
          observations: [
            answer('systolic', '118', 118),
            answer('diastolic', '76', 76),
            answer('weight', '61', 61.5),
            answer('counseling', 'Consejería sobre ITS', { uuid: 'sti', display: 'Consejería sobre ITS' }),
            answer('counseling', 'Educación sobre TBC', { uuid: 'tb', display: 'Educación sobre TBC' }),
          ],
        },
        {
          id: 'second',
          date: '2026-07-01T15:00:00Z',
          observations: [
            answer('systolic', '124', 124),
            answer('next', '2026-08-03', '2026-08-03T00:00:00.000+0000'),
            answer('unknown', 'Not in the table', 'Not in the table'),
          ],
        },
      ]}
    />,
  );

  expect(getAnswers('Blood pressure')).toEqual(['118/76', '124/—']);
  expect(getAnswers('Weight')).toEqual(['61.5', '—']);
  expect(getAnswers('Counseling')).toEqual(['Consejería sobre ITS, Educación sobre TBC', '—']);
  expect(getAnswers('Next appointment')[1]).toMatch(/03.*Aug.*2026/);
  expect(screen.queryByRole('rowheader', { name: 'Edema' })).not.toBeInTheDocument();
  expect(screen.queryByText('Not in the table')).not.toBeInTheDocument();
});

it('shows every control, also after the ninth', () => {
  render(
    <CareSummaryTable
      {...props}
      controls={Array.from({ length: 12 }, (_, index) => ({
        id: `control-${index}`,
        date: `2026-${String(index + 1).padStart(2, '0')}-10T15:00:00Z`,
        observations: [answer('weight', String(60 + index), 60 + index)],
      }))}
    />,
  );
  expect(screen.getAllByRole('columnheader')).toHaveLength(13);
  expect(getAnswers('Weight').at(-1)).toBe('71');
});

it('says when the controls of other pregnancies may be among them', async () => {
  render(
    <CareSummaryTable
      {...props}
      hasPregnancyRecord={false}
      controls={[{ id: 'only', date: '2026-06-01T15:00:00Z', observations: [answer('weight', '60', 60)] }]}
    />,
  );
  expect(screen.getByText('No current pregnancy recorded')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Add' }));
  expect(launchForm).toHaveBeenCalledWith('', props.mutate);
});
