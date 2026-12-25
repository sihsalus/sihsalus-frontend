import { type FetchResponse, openmrsFetch, userHasAccess, useSession } from '@openmrs/esm-framework';
import { fireEvent, screen, within } from '@testing-library/react';
import { renderWithSwr } from 'test-utils';

import CaseEncounterTable from './case-encounter-table.component';

const rows = ['First follow-up', 'Second follow-up'].map((title, index) => ({
  id: `synthetic-encounter-${index + 1}`,
  date: `0${index + 1} ene 2030`,
  title,
  professional: 'Synthetic professional',
  visitType: 'Synthetic visit',
}));

beforeEach(() => {
  vi.mocked(openmrsFetch)
    .mockReset()
    .mockResolvedValue({ data: { obs: [] } } as FetchResponse);
  vi.mocked(useSession).mockReturnValue({ user: { uuid: 'synthetic-reader', privileges: [] } } as ReturnType<
    typeof useSession
  >);
  vi.mocked(userHasAccess).mockReturnValue(false);
});

it('allows reading and expanding encounters without exposing edit or delete commands', async () => {
  const edit = vi.fn();
  const remove = vi.fn();
  renderWithSwr(<CaseEncounterTable rows={rows} onEdit={edit} onDelete={remove} />);
  fireEvent.click(screen.getByRole('button', { name: 'Details of First follow-up, 01 ene 2030' }));
  expect(await screen.findByText('No observations found')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
  expect(userHasAccess).toHaveBeenCalledWith('app:home.seguimientoCasos.editar', expect.anything());
  expect(edit).not.toHaveBeenCalled();
  expect(remove).not.toHaveBeenCalled();
});

it('targets the expanded encounter for both mutations with the current shared edit privilege', () => {
  vi.mocked(userHasAccess).mockImplementation((privilege) => privilege === 'app:home.seguimientoCasos.editar');
  const edit = vi.fn();
  const remove = vi.fn();
  renderWithSwr(<CaseEncounterTable rows={rows} onEdit={edit} onDelete={remove} />);
  const toggle = screen.getByRole('button', { name: 'Details of Second follow-up, 02 ene 2030' });
  fireEvent.click(toggle);
  expect(toggle).toHaveAttribute('aria-expanded', 'true');
  const details = document.getElementById(toggle.getAttribute('aria-controls') ?? '');
  if (!details) throw new Error('The selected encounter details must exist');
  fireEvent.click(within(details).getByRole('button', { name: 'Edit' }));
  fireEvent.click(within(details).getByRole('button', { name: 'Delete' }));
  expect(edit).toHaveBeenCalledExactlyOnceWith('synthetic-encounter-2');
  expect(remove).toHaveBeenCalledExactlyOnceWith('synthetic-encounter-2');
});

it('says when the details of an encounter could not be read', async () => {
  vi.mocked(openmrsFetch).mockRejectedValue(new Error('Synthetic private detail'));
  renderWithSwr(<CaseEncounterTable rows={rows} onEdit={vi.fn()} onDelete={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: /^Details of First follow-up/ }));
  expect(await screen.findByRole('alert')).toHaveTextContent('The details of this encounter could not be loaded.');
  expect(screen.queryByText('No observations found')).not.toBeInTheDocument();
});
