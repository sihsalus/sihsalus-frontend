import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { PropsWithChildren } from 'react';
import FormsList from './forms-list.component';

vi.mock('@openmrs/esm-framework', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@openmrs/esm-framework')>()),
  ResponsiveWrapper: ({ children }: PropsWithChildren) => <>{children}</>,
  useLayoutType: () => 'desktop',
  getCoreTranslation: () => 'No se pudo cargar la información.',
  getUserFacingErrorMessage: (_error: unknown, fallback: string) => fallback,
  logError: vi.fn(),
}));

const forms = ['Consejería', 'Seguimiento'].map((name, index) => ({
  form: { uuid: `form-${index}`, name, published: true, retired: false, version: '1', resources: [] },
  associatedEncounters: [{ uuid: `encounter-${index}`, encounterDatetime: '2026-01-10' }],
}));

it('finds an accented form and restores the original choices when the search is cleared', async () => {
  const user = userEvent.setup();
  const handleFormOpen = vi.fn();
  render(<FormsList completedForms={forms} handleFormOpen={handleFormOpen} />);

  const search = screen.getByRole('searchbox', { name: 'Buscar formularios' });
  await user.type(search, ' CONSEJERIA ');
  expect(screen.queryByRole('button', { name: 'Seguimiento' })).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Consejería' }));
  expect(handleFormOpen).toHaveBeenCalledExactlyOnceWith(forms[0].form, 'encounter-0');

  await user.type(search, 'xyz');
  expect(screen.getByRole('status')).toHaveTextContent('Ningún formulario coincide con la búsqueda.');
  await user.click(screen.getByRole('button', { name: 'Borrar búsqueda' }));
  expect(search).toHaveValue('');
  expect(search).toHaveFocus();
  for (const { form } of forms) expect(screen.getByRole('button', { name: form.name })).toBeVisible();
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
  expect(handleFormOpen).toHaveBeenCalledTimes(1);
});

it('distinguishes loading, empty, and failed requests even when stale rows are available', () => {
  const handleFormOpen = vi.fn();
  const { rerender } = render(<FormsList handleFormOpen={handleFormOpen} />);
  expect(screen.getByRole('progressbar')).toBeVisible();

  rerender(<FormsList completedForms={[]} handleFormOpen={handleFormOpen} />);
  expect(screen.getByRole('status')).toHaveTextContent('No hay formularios disponibles para esta atención.');
  expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();

  rerender(<FormsList completedForms={forms} error={new Error('synthetic failure')} handleFormOpen={handleFormOpen} />);
  expect(screen.getByText('No se pudo cargar la información.')).toBeVisible();
  expect(screen.queryByText('synthetic failure')).not.toBeInTheDocument();
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Consejería' })).not.toBeInTheDocument();
});
