import { type FetchResponse, openmrsFetch, showModal } from '@openmrs/esm-framework';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import dayjs from 'dayjs';
import { renderWithSwr } from 'test-utils';
import { useStockTagLocations } from '../stock-lookups/stock-lookups.resource';
import StockListModal, { type StockListModalProps } from './stock-list.modal';
import StockSummary from './stock-summary.component';

vi.mock('../stock-lookups/stock-lookups.resource', async () => ({
  ...(await vi.importActual('../stock-lookups/stock-lookups.resource')),
  useStockTagLocations: vi.fn(),
}));

const mockOpenmrsFetch = vi.mocked(openmrsFetch);
const mockUseStockTagLocations = vi.mocked(useStockTagLocations);

const store = { id: 'store', name: 'Main Store', resourceType: 'Location' as const };

const syrup = { uuid: 'syrup', drugName: 'PARACETAMOL 120 mg/5 mL', drugUuid: 'syrup-drug' };
const tablets = { uuid: 'tablets', drugName: 'AMOXICILINA 500 mg', drugUuid: 'tablets-drug' };
const gloves = { uuid: 'gloves', commonName: 'Guantes' };

const inDays = (days: number) => dayjs().startOf('day').add(days, 'day').toISOString();

const batch = (uuid: string, stockItemUuid: string, days: number) => ({
  uuid,
  batchNo: uuid.toUpperCase(),
  expiration: inDays(days),
  stockItemUuid,
});

/** What is left of a batch. The rows of the server do not tell which item they are about. */
const kept = (stockItemUuid: string, stockBatchUuid: string, quantity: number, days: number) => ({
  row: {
    batchNumber: stockBatchUuid.toUpperCase(),
    expiration: inDays(days),
    locationUuid: 'store',
    partyName: 'Main Store',
    partyUuid: 'store-party',
    quantity,
    quantityUoM: 'Caja',
    stockBatchUuid,
  },
  stockItemUuid,
});

const disposal = (uuid: string, reasonName?: string) => ({ uuid, reasonName });

/** What the inventory module would answer. Each test changes only what it is about. */
const makeServer = () => ({
  batchesInStock: [batch('later', 'tablets', 120), batch('sooner', 'syrup', 20), batch('far', 'syrup', 400)],
  disposals: [disposal('d1', 'Vencimiento'), disposal('d2', 'Vencimiento'), disposal('d3')],
  everyBatch: [batch('later', 'tablets', 120), batch('sooner', 'syrup', 20), batch('far', 'syrup', 400)],
  inventory: [kept('syrup', 'sooner', 12, 20), kept('tablets', 'later', 3, 120)],
  items: [syrup, tablets, gloves] as Array<{ expiryNotice?: number; uuid: string }>,
  pending: [
    {
      uuid: 'requisition',
      destinationName: 'Main Store',
      operationDate: inDays(-1),
      operationNumber: 'MAI-RQ-0007',
      operationTypeName: 'Requisition',
      sourceName: 'Main Pharmacy',
      status: 'SUBMITTED',
    },
  ],
  privileges: [{ privilege: 'App: stockmanagement.stockItems' }],
});

let server = makeServer();

const page = <T,>(rows: Array<T>, query: URLSearchParams) => {
  const limit = Number(query.get('limit')) || rows.length;
  const start = Number(query.get('startIndex')) * limit;
  return { results: rows.slice(start, start + limit), totalCount: rows.length };
};

const answer = (url: string): unknown => {
  const { pathname, searchParams } = new URL(url, globalThis.location.origin);
  switch (pathname.split('/').at(-1)) {
    case 'session':
      return { privileges: server.privileges };
    case 'stockitem':
      return page(server.items, searchParams);
    case 'stockbatch':
      return page(searchParams.has('locationUuid') ? server.batchesInStock : server.everyBatch, searchParams);
    case 'stockiteminventory':
      return page(
        server.inventory
          .filter(({ stockItemUuid }) => stockItemUuid === searchParams.get('stockItemUuid'))
          .map(({ row }) => row),
        searchParams,
      );
    case 'stockoperation':
      return page<unknown>(searchParams.has('operationTypeUuid') ? server.disposals : server.pending, searchParams);
    default:
      throw new Error(`Unexpected request: ${url}`);
  }
};

const failFor = (resource: string) =>
  mockOpenmrsFetch.mockImplementation(async (url: string) => {
    if (url.includes(`/${resource}?`)) {
      throw new Error('Synthetic failure');
    }
    return { data: answer(url) } as FetchResponse;
  });

const requestedUrls = (resource: string) =>
  mockOpenmrsFetch.mock.calls.map(([url]) => url).filter((url) => url.includes(`/${resource}?`));

const findCard = async (title: string | RegExp) => {
  const card = await screen.findByRole('region', { name: title });
  await waitFor(() => expect(card.querySelector('.cds--skeleton__text')).not.toBeInTheDocument());
  return within(card);
};

const placesInStock = (places = [store]) =>
  mockUseStockTagLocations.mockReturnValue({ error: undefined, isLoading: false, stockLocations: places });

describe('StockSummary', () => {
  beforeEach(() => {
    server = makeServer();
    placesInStock();
    mockOpenmrsFetch.mockImplementation(async (url: string) => ({ data: answer(url) }) as FetchResponse);
  });

  it('lists what expires first with its batch, its place and what is left', async () => {
    renderWithSwr(<StockSummary />);
    const card = await findCard('About to expire');

    const batches = card.getAllByRole('listitem');
    expect(batches).toHaveLength(2);
    expect(batches[0]).toHaveTextContent('PARACETAMOL 120 mg/5 mL');
    expect(batches[0]).toHaveTextContent('Batch SOONER');
    expect(batches[0]).toHaveTextContent('Main Store');
    expect(batches[0]).toHaveTextContent(/Expires on \d/);
    expect(await within(batches[0]).findByText('12 Caja')).toBeInTheDocument();
    expect(batches[1]).toHaveTextContent('AMOXICILINA 500 mg');
    expect(card.queryByRole('button')).not.toBeInTheDocument();
  });

  it('warns about each item as long before as the item says', async () => {
    server.items = [{ ...syrup, expiryNotice: 10 }, { ...tablets, expiryNotice: 150 }, gloves];
    renderWithSwr(<StockSummary />);
    const card = await findCard('About to expire');

    expect(card.getAllByRole('listitem')).toHaveLength(1);
    expect(card.getByRole('listitem')).toHaveTextContent('AMOXICILINA 500 mg');
  });

  it('puts first what expired and is still kept, and leaves out what was used up', async () => {
    server.everyBatch.push(batch('expired', 'syrup', -10), batch('used-up', 'syrup', -40), batch('old', 'syrup', -900));
    server.inventory.push(
      kept('syrup', 'expired', 4, -10),
      kept('syrup', 'used-up', 0, -40),
      kept('syrup', 'old', 8, -900),
    );
    renderWithSwr(<StockSummary />);
    const card = await findCard('About to expire');

    expect(await card.findByText(/expired batches are still in stock/)).toBeInTheDocument();
    const batches = card.getAllByRole('listitem');
    expect(batches).toHaveLength(3);
    expect(batches[0]).toHaveTextContent('PARACETAMOL 120 mg/5 mL');
    expect(batches[0]).toHaveTextContent('Batch EXPIRED');
    expect(batches[0]).toHaveTextContent('4 Caja');
    expect(batches[0]).toHaveTextContent(/Expired on \d/);
    expect(requestedUrls('stockiteminventory').every((url) => url.includes('excludeExpired=false'))).toBe(true);
  });

  it('says so when it could not check the expired batches', async () => {
    server.everyBatch.push(batch('expired', 'syrup', -10));
    failFor('stockiteminventory');
    renderWithSwr(<StockSummary />);
    const card = await findCard('About to expire');

    expect(await card.findByText('Could not check whether expired batches are still in stock.')).toBeInTheDocument();
    expect(card.getAllByRole('listitem')).toHaveLength(2);
  });

  it('counts every item without stock, supplies included', async () => {
    renderWithSwr(<StockSummary />);
    const card = await findCard('Out of stock');

    expect(card.getAllByRole('listitem').map(({ textContent }) => textContent)).toEqual(['Guantes']);
  });

  it('reads every page of the list, whose position the server counts in pages', async () => {
    server.items = Array.from({ length: 501 }, (_, index) => ({ uuid: `item-${index}`, commonName: `Item ${index}` }));
    renderWithSwr(<StockSummary />);
    const card = await findCard('Out of stock');

    expect(card.getByText('501')).toBeInTheDocument();
    expect(requestedUrls('stockitem').some((url) => url.includes('startIndex=1&limit=500&'))).toBe(true);
  });

  it('opens the entire list from a card that does not fit', async () => {
    const user = userEvent.setup();
    server.items = Array.from({ length: 12 }, (_, index) => ({ uuid: `item-${index}`, commonName: `Item ${index}` }));
    renderWithSwr(<StockSummary />);
    const card = await findCard('Out of stock');
    expect(card.getAllByRole('listitem')).toHaveLength(5);

    await user.click(card.getByRole('button', { name: 'View all (12)' }));

    expect(showModal).toHaveBeenCalledWith(
      'stock-list-modal',
      expect.objectContaining({ headers: ['Item', 'Type'], title: 'Out of stock' }),
    );
    const [, list] = vi.mocked(showModal).mock.lastCall;
    expect((list as unknown as StockListModalProps).rows).toHaveLength(12);
  });

  it('shows which operations wait for somebody and where to attend them', async () => {
    renderWithSwr(<StockSummary />);
    const card = await findCard('Pending operations');

    expect(card.getByRole('listitem')).toHaveTextContent('Requisition MAI-RQ-0007');
    expect(card.getByRole('listitem')).toHaveTextContent('Main Pharmacy → Main Store');
    expect(card.getByRole('link', { name: 'View operations' })).toHaveAttribute(
      'href',
      expect.stringMatching(/stock-management\/operations\?status=pending$/),
    );
    expect(requestedUrls('stockoperation').some((url) => url.includes('NEW%2CSUBMITTED%2CDISPATCHED%2CRETURNED'))).toBe(
      true,
    );
  });

  it('counts the disposals by the reason that was recorded', async () => {
    renderWithSwr(<StockSummary />);
    const card = await findCard('Disposals in the last 12 months');

    const reasons = card.getAllByRole('listitem');
    expect(reasons[0]).toHaveTextContent('Vencimiento');
    expect(within(reasons[0]).getByText('2')).toBeInTheDocument();
    expect(reasons[1]).toHaveTextContent('No reason recorded');
  });

  it('shows an error instead of a zero', async () => {
    failFor('stockitem');
    renderWithSwr(<StockSummary />);

    expect(await screen.findAllByText('Error State')).toHaveLength(2);
    expect(screen.queryByText('Every item has stock.')).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Out of stock' })).not.toBeInTheDocument();
  });

  it('explains what is missing when no place keeps stock or the person has none', async () => {
    placesInStock([]);
    server.privileges = [];
    renderWithSwr(<StockSummary />);

    expect(screen.getByText('There are no places to keep stock')).toBeInTheDocument();
    expect(await screen.findByText('You have no stock places assigned')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Out of stock' })).not.toBeInTheDocument();
    expect(requestedUrls('stockitem')).toHaveLength(0);
  });
});

describe('StockListModal', () => {
  it('goes through the entire list by pages', async () => {
    const user = userEvent.setup();
    const rows = Array.from({ length: 12 }, (_, index) => ({ id: String(index), cells: [`Item ${index + 1}`] }));
    render(<StockListModal closeModal={vi.fn()} headers={['Item']} rows={rows} title="Out of stock" />);

    expect(screen.queryByRole('cell', { name: 'Item 11' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /next page/i }));

    expect(screen.getByRole('cell', { name: 'Item 11' })).toBeInTheDocument();
    expect(screen.queryByRole('cell', { name: 'Item 1' })).not.toBeInTheDocument();
  });
});
