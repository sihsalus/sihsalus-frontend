import { useLayoutType } from '@openmrs/esm-framework';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { ImagingTable, type ImagingTableColumn } from './imaging-table.component';

interface PaginationProps {
  pageNumber: number;
  totalItems: number;
  onPageNumberChange: (value: { page: number }) => void;
}

vi.mock('@openmrs/esm-patient-common-lib', () => ({
  PatientChartPagination: ({ pageNumber, totalItems, onPageNumberChange }: PaginationProps) => (
    <div data-testid="pagination">
      Page {pageNumber}, {totalItems} rows
      <button type="button" onClick={() => onPageNumberChange({ page: pageNumber + 1 })}>
        Next page
      </button>
    </div>
  ),
}));

interface Row {
  id: number;
  name: string;
  date?: string;
  room: string;
}

const columns: Array<ImagingTableColumn<Row>> = [
  { key: 'name', header: 'Name', render: ({ name }) => name },
  { key: 'date', header: 'Date', render: ({ date }) => date, noWrap: true },
  { key: 'room', header: 'Room', render: ({ room }) => room, collapsible: true },
];

const buildRows = (count: number): Array<Row> =>
  Array.from({ length: count }, (_, index) => ({
    id: index + 1,
    name: `Row ${index + 1}`,
    date: `Date ${index + 1}`,
    room: `Room ${index + 1}`,
  }));

const buildTable = (rows: Array<Row>, hasDetails = true) => (
  <ImagingTable
    columns={columns}
    getId={({ id }) => id}
    getName={({ name }) => name}
    items={rows}
    label="Synthetic rows"
    renderActions={({ name }) => <button type="button">{`Open ${name}`}</button>}
    renderDetails={hasDetails ? ({ name }) => <p>{`More about ${name}`}</p> : undefined}
  />
);

describe('ImagingTable', () => {
  beforeEach(() => {
    vi.mocked(useLayoutType).mockReturnValue('small-desktop');
  });

  it('opens and closes the details of a row from a button that names it', () => {
    render(buildTable(buildRows(2)));
    expect(screen.getByRole('table', { name: 'Synthetic rows' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Details of Row 2' })).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(screen.getByRole('button', { name: 'Details of Row 2' }));
    expect(screen.getByRole('button', { name: 'Details of Row 2' })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('More about Row 2')).toBeInTheDocument();
    expect(screen.queryByText('More about Row 1')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Details of Row 2' }));
    expect(screen.queryByText('More about Row 2')).not.toBeInTheDocument();
  });

  it('repeats in the details the columns that narrow screens hide', () => {
    render(buildTable(buildRows(1)));
    expect(screen.getAllByText('Room 1')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Details of Row 1' }));
    expect(screen.getAllByText('Room 1')).toHaveLength(2);
    expect(screen.getAllByText('Row 1')).toHaveLength(1);
  });

  it('shows a dash where a value is missing', () => {
    const [row] = buildRows(1);
    render(buildTable([{ ...row, date: undefined }]));
    const [, name, date, room] = screen.getAllByRole('cell').map(({ textContent }) => textContent);
    expect([name, date, room]).toEqual(['Row 1', '—', 'Room 1']);
  });

  it('places the other values below the name on a phone, except those of the details', () => {
    vi.mocked(useLayoutType).mockReturnValue('phone');
    const [first, second] = buildRows(2);
    render(buildTable([first, { ...second, date: undefined }]));
    expect(screen.getAllByRole('columnheader').map(({ textContent }) => textContent)).toEqual([
      'Details',
      'Name',
      'Action',
    ]);
    const [firstRow, secondRow] = screen.getAllByRole('row').slice(1);
    expect(within(firstRow).getAllByRole('cell')[1]).toHaveTextContent(/^Row 1\s*Date 1$/);
    expect(within(secondRow).getAllByRole('cell')[1]).toHaveTextContent(/^Row 2$/);
    expect(screen.queryByText('Room 1')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Details of Row 1' }));
    expect(screen.getByText('Room 1')).toBeInTheDocument();
  });

  it('also does it on a tablet, unless the details can take the columns that do not fit', () => {
    vi.mocked(useLayoutType).mockReturnValue('tablet');
    const { rerender } = render(buildTable(buildRows(1)));
    expect(screen.getAllByRole('columnheader')).toHaveLength(5);

    rerender(buildTable(buildRows(1), false));
    expect(screen.getAllByRole('columnheader').map(({ textContent }) => textContent)).toEqual(['Name', 'Action']);
    expect(screen.getAllByRole('cell')[0]).toHaveTextContent(/^Row 1\s*Date 1$/);
  });

  it('shows pages only when the rows do not fit on one', () => {
    const { rerender } = render(buildTable(buildRows(10)));
    expect(screen.queryByTestId('pagination')).not.toBeInTheDocument();
    rerender(buildTable(buildRows(11)));
    expect(screen.getByTestId('pagination')).toHaveTextContent('Page 1, 11 rows');
    expect(screen.queryByText('Row 11')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(screen.getByText('Row 11')).toBeInTheDocument();
  });

  it('returns to a page that exists after the last row of a page is removed', () => {
    const { rerender } = render(buildTable(buildRows(11)));
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(screen.queryByText('Row 1')).not.toBeInTheDocument();
    rerender(buildTable(buildRows(10)));
    expect(screen.getByText('Row 1')).toBeInTheDocument();
    expect(screen.getByText('Row 10')).toBeInTheDocument();
  });
});
