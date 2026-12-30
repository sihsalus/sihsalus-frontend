import { openmrsFetch, showModal } from '@openmrs/esm-framework';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithSwr } from 'test-utils';
import type { SearchHistoryItem } from '../types';
import SavedCohorts from './saved-cohorts/saved-cohorts.component';
import SavedQueries from './saved-queries/saved-queries.component';
import SearchHistoryOptions from './search-history/search-history-options/search-history-options.component';

const searchItem: SearchHistoryItem = {
  id: '1',
  description: 'Synthetic criteria',
  results: '1',
  patients: [],
  memberIds: [101],
  parameters: { type: 'synthetic', columns: [], rowFilters: [], customRowFilterCombination: '' },
};

let saved: Array<{ description: string; name: string; uuid: string }>;

beforeEach(() => {
  saved = [{ uuid: 'first', name: 'First saved', description: 'Synthetic' }];
  vi.mocked(openmrsFetch).mockImplementation((_url, options) => {
    if (options?.method === 'POST') {
      saved = [...saved, { uuid: 'second', name: 'Second saved', description: 'Synthetic' }];
    }
    if (options?.method === 'DELETE') {
      saved = saved.slice(1);
    }
    return Promise.resolve({ data: { results: saved } }) as never;
  });
});

const lastModal = () => vi.mocked(showModal).mock.calls.at(-1)[1] as Record<string, (...values: unknown[]) => unknown>;

it('shows a cohort as soon as it is saved, and removes it as soon as it is deleted', async () => {
  const user = userEvent.setup();
  renderWithSwr(
    <>
      <SearchHistoryOptions searchItem={searchItem} updateSearchHistory={vi.fn()} />
      <SavedCohorts onViewCohort={vi.fn()} />
    </>,
  );
  await screen.findByText('First saved');

  await user.click(screen.getByRole('button', { name: 'Search history options' }));
  await user.click(screen.getByText('Save cohort'));
  await act(async () => {
    await lastModal().onSave('Second saved', 'Synthetic');
  });
  expect(await screen.findByText('Second saved')).toBeInTheDocument();

  const row = screen.getByText('First saved').closest('tr');
  await user.click(within(row).getByRole('button'));
  await user.click(await screen.findByText('Delete'));
  await act(async () => {
    await lastModal().onDeleteCohort();
  });
  await waitFor(() => expect(screen.queryByText('First saved')).not.toBeInTheDocument());
});

it('shows a query as soon as it is saved', async () => {
  const user = userEvent.setup();
  renderWithSwr(
    <>
      <SearchHistoryOptions searchItem={searchItem} updateSearchHistory={vi.fn()} />
      <SavedQueries onViewQuery={vi.fn()} />
    </>,
  );
  await screen.findByText('First saved');

  await user.click(screen.getByRole('button', { name: 'Search history options' }));
  await user.click(screen.getByText('Save query'));
  await act(async () => {
    await lastModal().onSaveQuery({ queryName: 'Second saved', queryDescription: 'Synthetic' });
  });
  expect(await screen.findByText('Second saved')).toBeInTheDocument();
});
