import { type FetchResponse, openmrsFetch, type Session, useSession } from '@openmrs/esm-framework';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useReactToPrint } from 'react-to-print';
import { renderWithSwr } from 'test-utils';
import { type StockItemTransactionDTO } from '../../core/api/types/stockItem/StockItemTransaction';
import StockCardModal, { type StockCardModalProps } from './stock-card.modal';
import { buildStockCard, fetchStockCard } from './stock-card.resource';

vi.mock('react-to-print', () => ({ useReactToPrint: vi.fn() }));

const mockOpenmrsFetch = vi.mocked(openmrsFetch);
const mockUseReactToPrint = vi.mocked(useReactToPrint);

const box = { packagingUomFactor: '24', packagingUomName: 'Box' };
const bottle = { packagingUomFactor: '1', packagingUomName: 'Bottle' };

const move = (uuid: string, dateCreated: string, quantity: number, extra: object) =>
  ({
    uuid,
    dateCreated,
    expiration: '2027-01-13T00:00:00.000+0000',
    isPatientTransaction: false,
    partyName: 'Main Store',
    partyUuid: 'store',
    quantity,
    stockBatchNo: 'L-200',
    ...extra,
  }) as unknown as StockItemTransactionDTO;

/** As the server gives them: the newest first. */
const movements = [
  move('delivery', '2026-12-23T03:30:00.000+0000', -2, { ...bottle, isPatientTransaction: true }),
  move('disposal', '2026-12-21T15:00:00.000+0000', -0.5, {
    ...box,
    operationSourcePartyName: 'Main Store',
    stockOperationNumber: 'MAI-DIS-0004',
    stockOperationTypeName: 'Disposal',
  }),
  move('receipt', '2026-12-01T15:00:00.000+0000', 4, {
    ...box,
    operationDestinationPartyName: 'Main Store',
    operationSourcePartyName: 'CENARES',
    stockOperationNumber: 'MAI-RE-0016',
    stockOperationTypeName: 'Receipt',
  }),
];

const summarize = ({ closing, opening, rows }: ReturnType<typeof buildStockCard>) => ({
  closing,
  opening,
  rows: rows.map(({ balance, movement, units }) => [movement.uuid, units, balance]),
});

describe('buildStockCard', () => {
  it('goes back from what there is now, in single units', () => {
    // 10 bottles that were there before, 96 that arrived, 12 that were thrown away and 2 that were handed over.
    expect(summarize(buildStockCard(movements, 92))).toEqual({
      closing: 92,
      opening: 10,
      rows: [
        ['receipt', 96, 106],
        ['disposal', -12, 94],
        ['delivery', -2, 92],
      ],
    });
  });

  it('ends with what there was on its last day', () => {
    expect(summarize(buildStockCard(movements, 92, new Date('2026-12-21T23:59:59.999Z')))).toEqual({
      closing: 94,
      opening: 10,
      rows: [
        ['receipt', 96, 106],
        ['disposal', -12, 94],
      ],
    });
  });

  it('does not lose units in the decimals of the server', () => {
    const third = move('third', '2026-12-21T15:00:00.000+0000', 0.33333, { ...box, packagingUomFactor: '3' });
    expect(summarize(buildStockCard([third], 1))).toEqual({ closing: 1, opening: 0, rows: [['third', 1, 1]] });
  });

  it('is only the current stock when nothing moved', () => {
    expect(buildStockCard([], 7)).toEqual({ closing: 7, opening: 7, rows: [] });
  });
});

const inventory = [
  { batchNumber: 'L-200', quantity: 3, quantityFactor: '24' },
  { batchNumber: 'L-201', quantity: 20, quantityFactor: '1' },
];

const answer = (url: string) => {
  const { pathname, searchParams } = new URL(url, globalThis.location.origin);
  if (pathname.endsWith('/stockiteminventory')) {
    return { results: searchParams.get('partyUuid') === 'store' ? inventory : [] };
  }
  const results = searchParams.get('partyUuid') === 'store' ? movements : [];
  return { results, totalCount: results.length };
};

describe('StockCardModal', () => {
  beforeEach(() => {
    vi.stubEnv('TZ', 'America/Lima');
    mockUseReactToPrint.mockReturnValue(vi.fn());
    mockOpenmrsFetch.mockImplementation(async (url: string) => ({ data: answer(url) }) as FetchResponse);
    vi.mocked(useSession).mockReturnValue({
      authenticated: true,
      sessionId: 'session',
      sessionLocation: { display: 'Hospital Santa Clotilde' },
      user: { person: { display: 'Rosa Quispe' } },
    } as unknown as Session);
  });

  afterEach(() => vi.unstubAllEnvs());

  const props: StockCardModalProps = {
    closeModal: vi.fn(),
    days: null,
    itemName: 'PARACETAMOL 120 mg/5 mL',
    itemUuid: 'syrup',
    partyUuid: 'store',
    places: [
      { label: 'Main Store', value: 'store' },
      { label: 'Main Pharmacy', value: 'pharmacy' },
    ],
    unit: 'Bottle',
  };

  const getRows = () =>
    screen
      .getAllByRole('row')
      .slice(1)
      .map((row) => Array.from(row.children, ({ textContent }) => textContent));

  it('shows what was left after each movement, with the days and hours of the hospital', async () => {
    renderWithSwr(<StockCardModal {...props} />);

    await screen.findByRole('table');
    const [opening, receipt, disposal, delivery, closing] = getRows();
    expect(opening).toEqual(['Opening balance', '10']);
    expect(receipt[1]).toMatch(/^Receipt MAI-RE-0016\s*From CENARES$/);
    expect(receipt[2]).toBe('L-200');
    // The expiry is a day without an hour: it is never the day before.
    expect(receipt[3]).toContain('13');
    expect(receipt.slice(4)).toEqual(['96', '', '106']);
    expect(disposal.slice(4)).toEqual(['', '12', '94']);
    // 03:30 in the server is still the day before in Peru.
    expect(delivery[0]).toMatch(/22.*Dec.*10:30\sPM/);
    expect(delivery[1]).toContain('Delivery to a patient');
    expect(closing).toEqual(['Closing balance', '92']);
    expect(screen.getByText(/^Printed on .+ by Rosa Quispe$/)).toBeInTheDocument();
  });

  it('asks again when another place is chosen', async () => {
    const user = userEvent.setup();
    renderWithSwr(<StockCardModal {...props} />);
    await screen.findByText('MAI-RE-0016');

    await user.selectOptions(screen.getByRole('combobox', { name: 'Place' }), 'Main Pharmacy');

    await waitFor(() => expect(screen.queryByText('MAI-RE-0016')).not.toBeInTheDocument());
    await waitFor(() =>
      expect(getRows()).toEqual([
        ['Opening balance', '0'],
        ['Closing balance', '0'],
      ]),
    );
  });

  it('only prints the card, and not the window around it', async () => {
    const user = userEvent.setup();
    const print = vi.fn();
    mockUseReactToPrint.mockReturnValue(print);
    renderWithSwr(<StockCardModal {...props} />);
    expect(screen.getByRole('button', { name: 'Print' })).toBeDisabled();
    await screen.findByRole('table');

    await user.click(screen.getByRole('button', { name: 'Print' }));

    expect(print).toHaveBeenCalled();
    const printed = within(mockUseReactToPrint.mock.lastCall[0].content() as HTMLElement);
    expect(printed.getByRole('heading', { name: 'PARACETAMOL 120 mg/5 mL' })).toBeInTheDocument();
    expect(printed.getByRole('table')).toBeInTheDocument();
    expect(printed.queryByRole('combobox')).not.toBeInTheDocument();
  });

  it('says that it could not be loaded instead of showing an empty card', async () => {
    mockOpenmrsFetch.mockRejectedValue(new Error('Refused'));
    renderWithSwr(<StockCardModal {...props} />);

    expect(await screen.findByText('The stock card could not be loaded')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Print' })).toBeDisabled();
  });

  it('asks for every movement since its first day, and leaves out the ones after its last day', async () => {
    const card = await fetchStockCard('syrup', 'store', [new Date(2026, 11, 1), new Date(2026, 11, 21)]);

    expect(summarize(card).rows).toHaveLength(2);
    expect(card.closing).toBe(94);
    const url = mockOpenmrsFetch.mock.calls
      .map(([asked]) => String(asked))
      .find((asked) => asked.includes('transaction'));
    const { searchParams } = new URL(url ?? '', globalThis.location.origin);
    expect(searchParams.get('dateMin')).toBe('2026-12-01T05:00:00.000Z');
    // The balances are worked out from today, so what came later is needed too.
    expect(searchParams.has('dateMax')).toBe(false);
  });
});
