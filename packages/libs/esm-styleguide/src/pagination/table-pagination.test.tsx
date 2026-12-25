import { getCoreTranslation } from '@openmrs/esm-translations';
import { render, screen } from '@testing-library/react';

import { TablePagination } from './table-pagination.component';

it('takes every visible text from the core translations', () => {
  vi.mocked(getCoreTranslation).mockImplementation((key) => `[${key}]`);
  const { rerender } = render(<TablePagination pageSizes={[10]} totalItems={7} />);

  expect(screen.getByText('[paginationItemsPerPage]')).toBeInTheDocument();
  expect(screen.getByText('[paginationItemRange]')).toBeInTheDocument();
  expect(screen.getByText('[paginationOfOnePage]')).toBeInTheDocument();
  expect(screen.getByRole('combobox', { name: '[paginationPage]' })).toBeInTheDocument();

  rerender(<TablePagination pageSizes={[10]} totalItems={25} />);
  expect(screen.getByText('[paginationOfPages]')).toBeInTheDocument();
});

it('lets a table replace a text', () => {
  render(<TablePagination itemsPerPageText="Pacientes por página" pageSizes={[10]} totalItems={7} />);
  expect(screen.getByText('Pacientes por página')).toBeInTheDocument();
});
