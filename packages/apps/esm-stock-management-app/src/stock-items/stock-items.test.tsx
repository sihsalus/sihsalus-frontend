import {
  closeWorkspace,
  type FetchResponse,
  launchWorkspace,
  openmrsFetch,
  showModal,
  UserHasAccess,
} from '@openmrs/esm-framework';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithSwr } from 'test-utils';
import { type StockItemDTO } from '../core/api/types/stockItem/StockItem';
import StockItems from './stock-items.component';
import { stockItemCreatedEvent } from './stock-items.events';

const mockOpenmrsFetch = vi.mocked(openmrsFetch);
const mockUserHasAccess = vi.mocked(UserHasAccess);

const syrup = {
  uuid: 'syrup',
  commonName: 'Jarabe para la fiebre',
  conceptName: 'Paracetamol',
  defaultStockOperationsUoMName: 'Caja',
  dispensingUnitName: 'Frasco',
  drugName: 'PARACETAMOL 120 mg/5 mL',
  drugUuid: 'syrup-drug',
  reorderLevel: 20,
  reorderLevelUoMName: 'Frasco',
} as StockItemDTO;

const gloves = { uuid: 'gloves', commonName: 'Guantes', conceptName: 'Guantes' } as StockItemDTO;

const tablets = {
  uuid: 'tablets',
  drugName: 'AMOXICILINA 500 mg',
  drugUuid: 'tablets-drug',
} as StockItemDTO;

const requestedUrls = () => mockOpenmrsFetch.mock.calls.map(([url]) => url);

describe('StockItems', () => {
  beforeEach(() => {
    mockUserHasAccess.mockReset();
    vi.mocked(closeWorkspace).mockImplementation((_name, options) => {
      options?.onWorkspaceClose?.();
      return true;
    });
    mockOpenmrsFetch.mockImplementation(async (url: string) =>
      url.includes('/stockitem/')
        ? ({ data: tablets } as FetchResponse)
        : ({ data: { results: [syrup, gloves], totalCount: 2 } } as FetchResponse),
    );
  });

  it('tells each item by its exact name and opens what is known about it', async () => {
    const user = userEvent.setup();
    renderWithSwr(<StockItems />);

    const row = (await screen.findByText('PARACETAMOL 120 mg/5 mL')).closest('tr');
    expect(row).toHaveTextContent('Jarabe para la fiebre');
    expect(row).toHaveTextContent('Drug');
    expect(row).toHaveTextContent('20 Frasco');
    expect(screen.getAllByText('Guantes')).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: 'PARACETAMOL 120 mg/5 mL' }));

    expect(launchWorkspace).toHaveBeenCalledWith('stock-item-form-workspace', {
      formKey: expect.any(Number),
      stockItemUuid: 'syrup',
      workspaceTitle: 'PARACETAMOL 120 mg/5 mL',
    });
  });

  it('asks the server for the chosen type and the typed name', async () => {
    const user = userEvent.setup();
    renderWithSwr(<StockItems />);
    await screen.findByText('PARACETAMOL 120 mg/5 mL');

    await user.selectOptions(screen.getByRole('combobox', { name: 'Type' }), 'Other');
    await waitFor(() => expect(requestedUrls().at(-1)).toMatch(/\?isDrug=false&v=full&limit=10&totalCount=true$/));

    await user.type(screen.getByRole('searchbox', { name: 'Search stock items' }), 'g');
    await waitFor(() => expect(requestedUrls().at(-1)).toMatch(/\?isDrug=false&q=g&v=full&/));
  });

  it('finds nothing when the server answers a search with the whole list', async () => {
    const user = userEvent.setup();
    renderWithSwr(<StockItems />);
    await screen.findByText('PARACETAMOL 120 mg/5 mL');

    await user.type(screen.getByRole('searchbox', { name: 'Search stock items' }), 'zzz');

    expect(await screen.findByText('Nothing matches the search or the filters.')).toBeInTheDocument();
    expect(screen.queryByText('PARACETAMOL 120 mg/5 mL')).not.toBeInTheDocument();
  });

  it('keeps what the server found by another name of the drug', async () => {
    const user = userEvent.setup();
    mockOpenmrsFetch.mockImplementation(async (url: string) =>
      /[?&]q=/.test(url)
        ? ({ data: { results: [syrup], totalCount: 1 } } as FetchResponse)
        : ({ data: { results: [syrup, gloves], totalCount: 2 } } as FetchResponse),
    );
    renderWithSwr(<StockItems />);
    await screen.findByText('Guantes');

    await user.type(screen.getByRole('searchbox', { name: 'Search stock items' }), 'acetaminofen');

    await waitFor(() => expect(screen.queryByText('Guantes')).not.toBeInTheDocument());
    expect(screen.getByText('PARACETAMOL 120 mg/5 mL')).toBeInTheDocument();
  });

  it('puts the item just added on top without hiding any other', async () => {
    renderWithSwr(<StockItems />);
    await screen.findByText('PARACETAMOL 120 mg/5 mL');

    act(() => {
      globalThis.dispatchEvent(new CustomEvent(stockItemCreatedEvent, { detail: { stockItem: { uuid: 'tablets' } } }));
    });

    await screen.findByText('AMOXICILINA 500 mg');
    const [, ...rows] = screen.getAllByRole('row');
    expect(within(rows[0]).getByText('AMOXICILINA 500 mg')).toBeInTheDocument();
    expect(rows).toHaveLength(3);
  });

  it('opens the window that loads many items at once', async () => {
    const user = userEvent.setup();
    renderWithSwr(<StockItems />);

    await user.click(screen.getByRole('button', { name: 'Import' }));

    expect(showModal).toHaveBeenCalledWith('import-bulk-stock-items', { closeModal: expect.any(Function) });
  });

  it('lets whoever cannot change an item look at its stock, but not add any', async () => {
    mockUserHasAccess.mockImplementation(({ fallback }) => <>{fallback}</>);
    renderWithSwr(<StockItems />);

    expect(await screen.findByRole('button', { name: 'PARACETAMOL 120 mg/5 mL' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Import' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add stock item' })).not.toBeInTheDocument();
  });
});
