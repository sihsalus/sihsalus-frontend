import { openmrsFetch, showSnackbar } from '@openmrs/esm-framework';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { PropsWithChildren } from 'react';
import CohortBuilder from './cohort-builder.component';
import { search } from './cohort-builder.resources';
import { clearStoredSearchHistory, getStoredSearchHistory } from './search-history-store';

vi.mock('@sihsalus/esm-rbac', () => ({
  modulePrivileges: { cohortBuilder: 'app:constructorCohortes' },
  RequireModulePrivilege: ({ children }: PropsWithChildren) => children,
}));
vi.mock('./cohort-builder.resources', () => ({
  getCohortMembers: vi.fn(),
  getDataSet: vi.fn(),
  search: vi.fn(),
  useLocations: vi.fn(() => []),
}));
vi.mock('./use-options', () => ({ useOptions: vi.fn(() => []) }));

const mockSearch = vi.mocked(search);

beforeEach(() => {
  vi.mocked(openmrsFetch).mockResolvedValue({ data: { results: [] } } as never);
});

afterEach(clearStoredSearchHistory);

it('does not search when nothing was chosen, which would bring every patient', async () => {
  const user = userEvent.setup();
  render(<CohortBuilder />);

  await user.click(screen.getByRole('tab', { name: 'Encounters' }));
  await user.click(screen.getAllByTestId('search-btn').find((button) => button.closest('[hidden]') === null));

  expect(mockSearch).not.toHaveBeenCalled();
  expect(showSnackbar).toHaveBeenCalledWith(
    expect.objectContaining({ kind: 'warning', title: 'Choose at least one criterion' }),
  );
  expect(getStoredSearchHistory()).toEqual([]);
});

it('keeps in the history what was searched, in words', async () => {
  const user = userEvent.setup();
  mockSearch.mockResolvedValue({
    data: { rows: [{ patientId: 7, firstname: 'Ana', lastname: 'Prueba', age: 3, gender: 'F' }] },
  } as never);
  render(<CohortBuilder />);

  await user.click(screen.getByRole('tab', { name: 'Demographics' }));
  await user.type(screen.getByTestId('maxAge'), '5');
  await user.click(screen.getAllByTestId('search-btn').find((button) => button.closest('[hidden]') === null));

  expect(await screen.findByText('Ana Prueba')).toBeInTheDocument();
  expect(getStoredSearchHistory()[0].description).toBe('Gender: All; Age: up to 5; Condition: Alive');
});
