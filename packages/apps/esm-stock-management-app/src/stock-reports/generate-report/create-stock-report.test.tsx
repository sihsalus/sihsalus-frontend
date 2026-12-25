import {
  type FetchResponse,
  getDefaultsFromConfigSchema,
  openmrsFetch,
  showSnackbar,
  useConfig,
} from '@openmrs/esm-framework';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import dayjs from 'dayjs';
import { type ComponentProps } from 'react';
import { renderWithSwr } from 'test-utils';
import { type ConfigObject, configSchema } from '../../config-schema';
import { type BatchJob, parseParametersToMap } from '../../core/api/types/BatchJob';
import { useStockTagLocations } from '../../stock-lookups/stock-lookups.resource';
import StockReportForm from './create-stock-report.workspace';

vi.mock('../../stock-lookups/stock-lookups.resource', async () => ({
  ...(await vi.importActual('../../stock-lookups/stock-lookups.resource')),
  useStockTagLocations: vi.fn(),
}));

const mockOpenmrsFetch = vi.mocked(openmrsFetch);

const everywhere = ['StockItemCategory', 'Location', 'ChildLocations'];
const period = ['StartDate', 'EndDate'];
const reportTypes = [
  {
    name: 'Stock Status Report',
    parameters: ['Date', ...everywhere, 'InventoryGroupBy'],
    systemName: 'STOCK_STATUS_REPORT',
  },
  {
    name: 'Stock Forecast Report',
    parameters: [...period, ...everywhere, 'InventoryGroupBy', 'Limit', 'StockItem'],
    systemName: 'STOCK_FORECAST_REPORT',
  },
  { name: 'Stock Expiry Report', parameters: [...period, ...everywhere], systemName: 'STOCK_EXPIRY_REPORT' },
  {
    name: 'Fulfillment Prescriptions Report',
    parameters: [...period, ...everywhere, 'Patient', 'StockItem', 'Fullfillment'],
    systemName: 'FULFILLMENT_PRESCRIPTIONS_REPORT',
  },
  { name: 'Cold Chain Report', parameters: ['Date'], systemName: 'COLD_CHAIN_REPORT' },
].map((reportType) => ({ ...reportType, uuid: reportType.systemName }));

const syrupName = 'PARACETAMOL 120 mg/5 mL';

/** The places whose reports the person can see. In every other one they can only register operations. */
let reportPlaces: Array<string> = [];

const answer = (url: string): unknown => {
  const { pathname } = new URL(url, globalThis.location.origin);
  switch (pathname.replace('/ws/rest/v1/', '')) {
    case 'patient':
      return {
        results: [{ uuid: 'patient', identifiers: [{ identifier: '10000KP' }], person: { display: 'Rosa  Quispe' } }],
      };
    case 'stockmanagement/report':
      return { results: reportTypes };
    case 'stockmanagement/session':
      return {
        privileges: [
          { locationUuid: 'dispensary', privilege: 'Task: stockmanagement.stockoperations.mutate' },
          ...reportPlaces.map((locationUuid) => ({ locationUuid, privilege: 'App: stockmanagement.reports' })),
        ],
      };
    case 'stockmanagement/stockitem':
      return { results: [{ uuid: 'syrup', drugName: syrupName, drugUuid: 'syrup-drug' }], totalCount: 1 };
    default:
      return pathname.includes('/concept/')
        ? { uuid: 'categories', setMembers: [{ uuid: 'vaccine', display: 'Vacuna' }] }
        : { results: [] };
  }
};

type FormProps = ComponentProps<typeof StockReportForm>;

const renderForm = () => {
  const props: FormProps = {
    closeWorkspace: vi.fn(),
    closeWorkspaceWithSavedChanges: vi.fn(),
    promptBeforeClosing: vi.fn(),
    setTitle: vi.fn(),
  };
  return { ...renderWithSwr(<StockReportForm {...props} />), props };
};

const chooseReport = async (user: UserEvent, name: string) =>
  user.selectOptions(await screen.findByRole('combobox', { name: 'Report' }), name);

const generate = (user: UserEvent) => user.click(screen.getByRole('button', { name: 'Generate report' }));

const getRequests = () =>
  mockOpenmrsFetch.mock.calls.filter(([, init]) => init?.method === 'POST').map(([, init]) => init.body as BatchJob);

/** What the server would read of the last report asked for. */
const findRequest = async () => {
  await waitFor(() => expect(getRequests()).toHaveLength(1));
  const [{ batchJobType, description, parameters }] = getRequests();
  return { batchJobType, description, parameters: parseParametersToMap(parameters, ['param.report']) };
};

describe('StockReportForm', () => {
  beforeEach(() => {
    reportPlaces = ['store'];
    vi.mocked(useConfig<ConfigObject>).mockReturnValue(getDefaultsFromConfigSchema(configSchema));
    vi.mocked(useStockTagLocations).mockReturnValue({
      error: undefined,
      isLoading: false,
      stockLocations: [
        { id: 'store', name: 'Main Store', resourceType: 'Location' },
        { id: 'pharmacy', name: 'Main Pharmacy', resourceType: 'Location' },
        { id: 'dispensary', name: 'Dispensary', resourceType: 'Location' },
      ],
    });
    mockOpenmrsFetch.mockImplementation(
      async (url: string, init) => ({ data: init?.method === 'POST' ? { uuid: 'job' } : answer(url) }) as FetchResponse,
    );
  });

  it('asks for the stock of the only place of the person with only the options that the report takes', async () => {
    const user = userEvent.setup();
    const { props } = renderForm();

    expect(await screen.findByRole('button', { name: 'Generate report' })).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Place' })).not.toBeInTheDocument();

    await chooseReport(user, 'Stock on a date');
    expect(screen.getByText('What there was of each item at the end of a day.')).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'From' })).not.toBeInTheDocument();
    await user.selectOptions(screen.getByRole('combobox', { name: 'One row for' }), 'Item and place');
    await generate(user);

    expect(await findRequest()).toEqual({
      batchJobType: 'Report',
      description: 'Stock on a date',
      parameters: {
        Date: { description: 'Date', display: expect.stringContaining('20'), value: expect.stringMatching(/Z$/) },
        InventoryGroupBy: { description: 'One row for', display: 'Item and place', value: 'LocationStockItem' },
        Location: { description: 'Place', display: 'Main Store', value: 'store' },
      },
    });
    expect(getRequests()[0].parameters).toMatch(/^param\.report=STOCK_STATUS_REPORT\r\n/);
    await waitFor(() => expect(props.closeWorkspaceWithSavedChanges).toHaveBeenCalled());
    expect(showSnackbar).toHaveBeenCalledWith(expect.objectContaining({ kind: 'success', title: 'Report requested' }));
  });

  it('demands one of the places whose reports the person can see', async () => {
    const user = userEvent.setup();
    reportPlaces = ['store', 'pharmacy'];
    renderForm();

    await chooseReport(user, 'Stock on a date');
    const place = screen.getByRole('combobox', { name: 'Place' });
    expect(
      within(place)
        .getAllByRole('option')
        .map(({ textContent }) => textContent),
    ).toEqual(['Select an option', 'Main Pharmacy', 'Main Store']);
    await generate(user);

    // Without a place the server would make a report that nobody finds in the list.
    expect(await screen.findByText('Required')).toBeInTheDocument();
    await waitFor(() => expect(place).toHaveFocus());
    expect(getRequests()).toEqual([]);
  });

  it('tells whoever has no place that there are no reports to see', async () => {
    const user = userEvent.setup();
    reportPlaces = [];
    renderForm();

    await chooseReport(user, 'Stock on a date');

    expect(screen.getByText('You have no place assigned whose reports you can see.')).toBeInTheDocument();
  });

  it('sends the category and the place that were chosen', async () => {
    const user = userEvent.setup();
    reportPlaces = ['store', 'pharmacy'];
    renderForm();

    await chooseReport(user, 'Stock on a date');
    await screen.findByRole('option', { name: 'Vacuna' });
    await user.selectOptions(screen.getByRole('combobox', { name: 'Category' }), 'Vacuna');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Place' }), 'Main Pharmacy');
    await user.click(screen.getByRole('checkbox', { name: 'Also the places inside Main Pharmacy' }));
    await generate(user);

    expect((await findRequest()).parameters).toMatchObject({
      ChildLocations: { value: 'true' },
      Location: { display: 'Main Pharmacy', value: 'pharmacy' },
      StockItemCategory: { display: 'Vacuna', value: 'vaccine' },
    });
  });

  it('asks for the prescriptions with the spelling that the server understands', async () => {
    const user = userEvent.setup();
    renderForm();

    await chooseReport(user, 'Prescriptions by how much was delivered');
    const all = screen.getByRole('checkbox', { name: 'All the prescriptions' });
    expect(all).toBeChecked();
    await user.click(all);
    await generate(user);
    expect(await screen.findByText('Required')).toBeInTheDocument();
    expect(getRequests()).toEqual([]);

    await user.click(screen.getByRole('checkbox', { name: 'Not delivered' }));
    await user.click(screen.getByRole('checkbox', { name: 'In part' }));
    await user.type(screen.getByRole('combobox', { name: 'Patient' }), 'rosa');
    await user.click(await screen.findByText('Rosa Quispe'));
    await generate(user);

    expect((await findRequest()).parameters).toMatchObject({
      Fullfillment: { display: 'In part, Not delivered', value: 'Partial,None' },
      Patient: { display: 'Rosa Quispe', value: 'patient' },
    });
  });

  it('looks for the batches that will expire, on days without an hour', async () => {
    const user = userEvent.setup();
    const { props } = renderForm();

    await chooseReport(user, 'Expirations');
    expect(screen.getByRole('textbox', { name: 'Expires from' })).toHaveValue(dayjs().format('DD/MM/YYYY'));
    await generate(user);

    expect((await findRequest()).parameters).toMatchObject({
      EndDate: { value: dayjs().add(3, 'month').format('YYYY-MM-DD') },
      StartDate: { value: dayjs().format('YYYY-MM-DD') },
    });
    await waitFor(() => expect(props.closeWorkspaceWithSavedChanges).toHaveBeenCalled());
  });

  it('forecasts the months of one item from the last whole months', async () => {
    const user = userEvent.setup();
    renderForm();

    await chooseReport(user, 'Forecast of the stock');
    expect(screen.getByRole('textbox', { name: 'Consumption until' })).toHaveValue(
      dayjs().startOf('month').subtract(1, 'day').format('DD/MM/YYYY'),
    );
    const months = screen.getByRole('textbox', { name: 'Months to forecast' });
    expect(months).toHaveValue('4');
    await user.clear(months);
    await user.type(months, '2,5');
    await generate(user);
    expect(await screen.findByText('Type a whole number between 1 and 24')).toBeInTheDocument();

    await user.clear(months);
    await user.type(months, '6');
    await user.type(screen.getByRole('combobox', { name: 'Item' }), 'paracetamol');
    await user.click(await screen.findByText(syrupName));
    await generate(user);

    expect((await findRequest()).parameters).toMatchObject({
      Limit: { description: 'Months to forecast', value: '6' },
      StockItem: { display: syrupName, value: 'syrup' },
    });
  });

  it('offers a report that this version does not know with the name of the server', async () => {
    const user = userEvent.setup();
    renderForm();

    await chooseReport(user, 'Cold Chain Report');
    await generate(user);

    expect(await findRequest()).toMatchObject({ description: 'Cold Chain Report' });
  });

  it('keeps what was chosen when the server refuses it', async () => {
    const user = userEvent.setup();
    const { props } = renderForm();

    await chooseReport(user, 'Expirations');
    mockOpenmrsFetch.mockRejectedValue(new Error('Synthetic failure'));
    await generate(user);

    expect(await screen.findByText('The report could not be requested')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Report' })).toHaveValue('STOCK_EXPIRY_REPORT');
    expect(props.closeWorkspaceWithSavedChanges).not.toHaveBeenCalled();
  });
});
