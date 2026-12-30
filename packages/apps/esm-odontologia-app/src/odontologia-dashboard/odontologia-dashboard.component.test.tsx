import { launchWorkspace, userHasAccess } from '@openmrs/esm-framework';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { useOdontogramEncounter } from '../hooks/useOdontogramEncounter';
import { useOdontogramHistory } from '../hooks/useOdontogramHistory';
import { adultConfig } from '../odontogram/config/adultConfig';
import { createEmptyOdontogramData } from '../odontogram/types/odontogram';
import useOdontogramDataStore from '../store/odontogramDataStore';
import OdontologiaDashboard from './odontologia-dashboard.component';

vi.mock('../hooks/useOdontogramEncounter');
vi.mock('../hooks/useOdontogramHistory');

const save = vi.fn().mockResolvedValue({ uuid: 'saved-encounter' });

function historyOf(patientUuid: string): ReturnType<typeof useOdontogramHistory> {
  const base = {
    encounterUuid: `initial-of-${patientUuid}`,
    type: 'base' as const,
    date: '2026-12-01T10:00:00.000Z',
    label: `Initial of ${patientUuid}`,
    data: { ...createEmptyOdontogramData(adultConfig), observaciones: `Saved note of ${patientUuid}` },
  };
  return {
    attentionRecords: [],
    baseRecords: [base],
    error: null,
    groups: [{ base, attentions: [] }],
    isLoading: false,
    mutate: vi.fn(),
  };
}

const histories = { 'patient-a': historyOf('patient-a'), 'patient-b': historyOf('patient-b') };

beforeEach(() => {
  vi.mocked(userHasAccess).mockReturnValue(true);
  vi.mocked(useOdontogramEncounter).mockReturnValue({ save, error: null, isSaving: false });
  vi.mocked(useOdontogramHistory).mockImplementation((patientUuid) => histories[patientUuid as keyof typeof histories]);
  useOdontogramDataStore.setState({
    currentPatientUuid: null,
    selectedEncounterUuid: null,
    activeBaseEncounterUuid: null,
    data: createEmptyOdontogramData(adultConfig),
  });
});

// The chart updates this same dashboard, without mounting it again, when the next patient is already in memory.
it.each([
  { recordType: 'base', add: 'add-base-btn', baseEncounterUuid: undefined },
  { recordType: 'attention', add: 'add-attention-btn', baseEncounterUuid: 'initial-of-patient-b' },
])(
  'does not pass an unsaved $recordType odontogram to the next patient',
  async ({ recordType, add, ...expected }) => {
    const user = userEvent.setup();
    const { rerender } = render(<OdontologiaDashboard patientUuid="patient-a" />);
    await user.click(screen.getByTestId(add));
    // Every key redraws all the teeth, and a search by role reads each of them, so the note is pasted at once.
    await user.click(screen.getByLabelText(/Observaciones/, { selector: 'textarea' }));
    await user.paste('Draft A');
    expect(screen.getByDisplayValue('Draft A')).toBeInTheDocument();

    rerender(<OdontologiaDashboard patientUuid="patient-b" />);

    expect(screen.getByDisplayValue('Saved note of patient-b')).toBeInTheDocument();
    expect(screen.queryByDisplayValue('Draft A')).not.toBeInTheDocument();
    expect(screen.queryByTestId('save-edit-btn')).not.toBeInTheDocument();
    expect(screen.queryByTestId('continue-edit-btn')).not.toBeInTheDocument();

    await user.click(screen.getByTestId(add));
    await user.click(screen.getByTestId('save-edit-btn'));

    expect(save).toHaveBeenCalledExactlyOnceWith({
      patientUuid: 'patient-b',
      encounterUuid: undefined,
      data: createEmptyOdontogramData(adultConfig),
      recordType,
      baseEncounterUuid: expected.baseEncounterUuid,
    });
    // It draws the whole odontogram several times, which takes about five seconds when main runs every check.
  },
  20_000,
);

function withEvolution(history: ReturnType<typeof historyOf>) {
  const [base] = history.baseRecords;
  const attention = {
    ...base,
    encounterUuid: 'evolution-of-patient-a',
    parentBaseEncounterUuid: base.encounterUuid,
    type: 'attention' as const,
    date: '2026-12-02T10:00:00.000Z',
    label: 'Evolution of patient-a',
    data: { ...createEmptyOdontogramData(adultConfig), observaciones: 'Latest note' },
  };
  return {
    ...history,
    attentionRecords: [attention],
    groups: [{ base, attentions: [attention] }],
  };
}

it.each(['loading', 'error'])(
  'opens the latest evolution when the initial odontogram arrives first (%s)',
  async (state) => {
    const user = userEvent.setup();
    const history = historyOf('patient-a');
    vi.mocked(useOdontogramHistory).mockReturnValue({
      ...history,
      isLoading: state === 'loading',
      error: state === 'error' ? new Error('Synthetic history error') : null,
    });
    const { rerender } = render(<OdontologiaDashboard patientUuid="patient-a" />);

    const complete = withEvolution(history);
    vi.mocked(useOdontogramHistory).mockReturnValue(complete);
    rerender(<OdontologiaDashboard patientUuid="patient-a" />);
    expect(screen.getByDisplayValue('Latest note')).toBeInTheDocument();
    expect(within(screen.getByRole('navigation')).getByRole('button', { current: true })).toHaveTextContent(
      'Evolutivo 1',
    );

    // A deliberate selection must survive a subsequent refresh.
    await user.click(screen.getByText('Initial of patient-a'));
    vi.mocked(useOdontogramHistory).mockReturnValue({ ...complete, groups: [...complete.groups] });
    rerender(<OdontologiaDashboard patientUuid="patient-a" />);
    expect(screen.getByDisplayValue('Saved note of patient-a')).toBeInTheDocument();
    expect(save).not.toHaveBeenCalled();
  },
  20_000,
);

it('selects the new evolution after the expanded editor refreshes the history', async () => {
  const user = userEvent.setup();
  const history = historyOf('patient-a');
  let finishRefresh: () => void;
  const refresh = new Promise<Awaited<ReturnType<typeof history.mutate>>>((resolve) => {
    finishRefresh = () => resolve([undefined, undefined]);
  });
  history.mutate = vi.fn(() => refresh);
  vi.mocked(useOdontogramHistory).mockReturnValue(history);
  const { rerender } = render(<OdontologiaDashboard patientUuid="patient-a" />);
  await user.click(screen.getByTestId('add-attention-btn'));
  await user.click(screen.getByTestId('expand-odontogram-btn'));
  expect(launchWorkspace).toHaveBeenCalledOnce();
  const { onSaved } = vi.mocked(launchWorkspace).mock.calls[0][1] as { onSaved: () => void };
  act(() => {
    onSaved();
  });
  expect(history.mutate).toHaveBeenCalledOnce();
  expect(screen.getByDisplayValue('Saved note of patient-a')).toBeInTheDocument();

  vi.mocked(useOdontogramHistory).mockReturnValue(withEvolution(history));
  rerender(<OdontologiaDashboard patientUuid="patient-a" />);
  await act(async () => {
    finishRefresh();
    await refresh;
  });
  expect(screen.getByDisplayValue('Latest note')).toBeInTheDocument();
}, 20_000);
