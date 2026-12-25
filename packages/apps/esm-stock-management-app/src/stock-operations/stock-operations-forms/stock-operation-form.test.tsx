import {
  type FetchResponse,
  getDefaultsFromConfigSchema,
  openmrsFetch,
  type Session,
  showSnackbar,
  useConfig,
  useSession,
} from '@openmrs/esm-framework';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import dayjs from 'dayjs';
import { type ComponentProps } from 'react';
import { renderWithSwr } from 'test-utils';
import {
  adjustmentOpeationTypeMock,
  disposalOperationTypeMock,
  operationTypesMock,
  receiptOperationTypeMock,
  requisitionOperationTypeMock,
  stockIssueOperationtypeMock,
  tranferOutOperationTypeMock,
} from '../../../test-utils/mocks/operation-type.mock';
import { type ConfigObject, configSchema } from '../../config-schema';
import { type StockOperationDTO } from '../../core/api/types/stockOperation/StockOperationDTO';
import { type StockOperationType } from '../../core/api/types/stockOperation/StockOperationType';
import StockOperationForm from './stock-operation-form.component';

const mockOpenmrsFetch = vi.mocked(openmrsFetch);

const inDays = (days: number) => dayjs().add(days, 'day').format('YYYY-MM-DD');
/** The server writes a day as its midnight in UTC. */
const serverDay = (days: number) => `${inDays(days)}T00:00:00.000+0000`;

const parties = [
  { uuid: 'store', locationUuid: 'store-location', name: 'Main Store', tags: ['Main Store'] },
  { uuid: 'pharmacy', locationUuid: 'pharmacy-location', name: 'Main Pharmacy', tags: ['Main Pharmacy'] },
  { uuid: 'ward', locationUuid: 'ward-location', name: 'Ward', tags: [] },
  { uuid: 'diris', name: 'DIRIS Loreto', stockSourceUuid: 'diris-source' },
  { uuid: 'cenares', name: 'CENARES', stockSourceUuid: 'cenares-source' },
];

const mayRegisterIn = (...locationUuids: Array<string>) =>
  operationTypesMock.flatMap(({ uuid }) =>
    locationUuids.map((locationUuid) => ({
      locationUuid,
      operationTypeUuid: uuid,
      privilege: 'Task: stockmanagement.stockoperations.mutate',
    })),
  );

const withNames = (uuid: string, fullName: string, shortName: string) => ({
  uuid,
  display: fullName,
  names: [
    { conceptNameType: 'FULLY_SPECIFIED', locale: 'en', name: fullName },
    { conceptNameType: 'SHORT', locale: 'en', name: shortName },
  ],
});
const boxName = 'Inventory packaging unit: Box';
const catalogOptions = [
  withNames('expiry', 'Inventory adjustment reason: Expired', 'Expired'),
  withNames('box', boxName, 'Box'),
];

const syrupName = 'PARACETAMOL 120 mg/5 mL';
const syrup = {
  uuid: 'syrup',
  commonName: 'Jarabe para la fiebre',
  drugName: syrupName,
  hasExpiration: true,
  packagingUnits: [
    { uuid: 'syrup-bottle', factor: 1, packagingUomName: 'Bottle' },
    { uuid: 'syrup-box', factor: 24, isDefaultStockOperationsUoM: true, packagingUomName: boxName },
  ],
};
const gloves = {
  uuid: 'gloves',
  conceptName: 'GUANTES DE EXAMEN',
  hasExpiration: false,
  packagingUnits: [{ uuid: 'gloves-pair', factor: 1, packagingUomName: 'Pair' }],
};
const tablets = { uuid: 'tablets', drugName: 'PARACETAMOL 500 mg', hasExpiration: true, packagingUnits: [] };
const items = [syrup, gloves, tablets];

const batchOf = (uuid: string, batchNumber: string, days: number, quantity: number) => ({
  batchNumber,
  expiration: serverDay(days),
  quantity,
  quantityFactor: '24',
  quantityUoM: boxName,
  stockBatchUuid: uuid,
  stockItemUuid: 'syrup',
});
const inventory = [
  batchOf('late-batch', 'L-300', 400, 50),
  batchOf('next-batch', 'L-200', 20, 4),
  batchOf('expired-batch', 'L-100', -30, 3),
];

const savedLine = {
  uuid: 'saved-line',
  batchNo: 'L-200',
  commonName: syrup.commonName,
  expiration: serverDay(20),
  hasExpiration: true,
  packagingUnits: syrup.packagingUnits,
  quantity: 6,
  stockBatchUuid: 'next-batch',
  stockItemName: syrupName,
  stockItemPackagingUOMName: boxName,
  stockItemPackagingUOMUuid: 'syrup-box',
  stockItemUuid: 'syrup',
};

const disposal = {
  uuid: 'new',
  approvalRequired: true,
  dateCreated: '2026-12-09T15:00:00.000+0000',
  operationDate: '2026-12-09T15:00:00.000+0000',
  operationNumber: 'MAI-DIS-0002',
  operationType: 'disposed',
  operationTypeName: 'Disposal',
  operationTypeUuid: disposalOperationTypeMock.uuid,
  permission: { canEdit: true },
  reasonName: 'Inventory adjustment reason: Expired',
  reasonUuid: 'expiry',
  responsiblePersonFamilyName: 'Quispe',
  responsiblePersonGivenName: 'Rosa',
  responsiblePersonUuid: 'rosa',
  sourceName: 'Main Store',
  sourceUuid: 'store',
  status: 'NEW',
  stockOperationItems: [savedLine],
} as unknown as StockOperationDTO;

const requisition = {
  ...disposal,
  uuid: 'requisition',
  destinationName: 'Main Store',
  destinationUuid: 'store',
  operationNumber: 'MAI-REQ-0009',
  sourceName: 'Main Pharmacy',
  sourceUuid: 'pharmacy',
  stockOperationItems: [
    { ...savedLine, uuid: 'requested-line', batchNo: null, expiration: null, quantity: 5, stockBatchUuid: null },
  ],
} as unknown as StockOperationDTO;

let privileges = mayRegisterIn('store-location', 'pharmacy-location');
/** What the server says of an operation when it is asked for it. */
let operations: Record<string, StockOperationDTO> = {};
/** What the server answers instead of doing what it is asked, by the address that receives it. */
let refusals: Record<string, string> = {};
let sent: Array<{ body?: unknown; method: string; path: string }> = [];

const answer = (url: string): unknown => {
  const { pathname, searchParams } = new URL(url, globalThis.location.origin);
  const path = pathname.replace('/ws/rest/v1/', '').replace('stockmanagement/', '');
  const isCurrent = ({ expiration }: { expiration: string }) =>
    searchParams.get('excludeExpired') === 'false' || expiration > serverDay(0);

  switch (path) {
    case 'party':
      return { results: parties };
    case 'session':
      return { privileges };
    case 'stockbatch':
      return {
        results: [
          ...inventory.map(({ batchNumber, expiration, stockBatchUuid }) => ({
            uuid: stockBatchUuid,
            batchNo: batchNumber,
            expiration,
          })),
          { uuid: 'finished-batch', batchNo: 'L-050', expiration: serverDay(90) },
        ].filter(isCurrent),
      };
    case 'stockitem': {
      const found = items.filter((item) =>
        JSON.stringify(item)
          .toLowerCase()
          .includes((searchParams.get('q') ?? '').toLowerCase()),
      );
      return { results: found, totalCount: found.length };
    }
    case 'stockiteminventory':
      return {
        results: inventory
          .filter(({ stockItemUuid }) => stockItemUuid === searchParams.get('stockItemUuid'))
          .filter(isCurrent),
      };
    case 'stockoperationtype':
      return { results: operationTypesMock };
    case 'user':
      return { results: [{ uuid: 'luis', display: 'lsoto', person: { display: 'Luis Soto' } }] };
    default:
      return path.startsWith('concept/')
        ? { uuid: 'catalog', setMembers: catalogOptions }
        : (operations[path.replace('stockoperation/', '')] ?? { results: [] });
  }
};

type FormProps = ComponentProps<typeof StockOperationForm>;

const renderForm = (operationType: { uuid: string }, extraProps: Partial<FormProps> = {}) => {
  const props: FormProps = {
    closeWorkspace: vi.fn(),
    closeWorkspaceWithSavedChanges: vi.fn(),
    promptBeforeClosing: vi.fn(),
    setTitle: vi.fn(),
    stockOperationType: operationType as unknown as StockOperationType,
    ...extraProps,
  };
  return { ...renderWithSwr(<StockOperationForm {...props} />), props };
};

const addItem = async (user: UserEvent, search: string, name: string) => {
  await user.type(await screen.findByRole('searchbox', { name: 'Search for an item to add it' }), search);
  const found = await screen.findByRole('list', { name: 'Items found' });
  await user.click(within(found).getByRole('button', { name: new RegExp(name) }));
};

const lineOf = (name: string) => within(screen.getByRole('group', { name }));

const namesOfOptions = (select: HTMLElement) =>
  within(select)
    .getAllByRole('option')
    .map(({ textContent }) => textContent);

const findAlert = async (title: string) => (await screen.findByText(title)).closest<HTMLElement>('[role="alert"]');

describe('StockOperationForm', () => {
  beforeEach(() => {
    operations = {};
    privileges = mayRegisterIn('store-location', 'pharmacy-location');
    refusals = {};
    sent = [];
    vi.mocked(useConfig<ConfigObject>).mockReturnValue(getDefaultsFromConfigSchema(configSchema));
    vi.mocked(useSession).mockReturnValue({
      authenticated: true,
      sessionId: 'session',
      // The server leaves the gap of the middle name in the full name of whoever has none.
      user: { uuid: 'rosa', display: 'rquispe', person: { display: 'Rosa  Quispe' } },
    } as unknown as Session);
    mockOpenmrsFetch.mockImplementation(async (url: string, init) => {
      const path = url.split('/stockmanagement/')[1];
      if (init?.method !== 'POST' && init?.method !== 'DELETE') {
        return { data: answer(url) } as FetchResponse;
      }
      sent.push({ body: init.body, method: init.method, path });
      if (refusals[path]) {
        throw Object.assign(new Error('Refused'), { responseBody: { error: { message: refusals[path] } } });
      }
      return { data: { uuid: 'new', operationNumber: 'MAI-RE-0002' } } as FetchResponse;
    });
  });

  it('registers what arrived with the day that its package shows', async () => {
    const user = userEvent.setup();
    const { props } = renderForm(receiptOperationTypeMock);

    await user.selectOptions(await screen.findByRole('combobox', { name: 'Comes from' }), 'DIRIS Loreto');
    expect(screen.getByRole('combobox', { name: 'Responsible Person' })).toHaveValue('Rosa Quispe');
    await addItem(user, 'jarabe', syrupName);
    const line = lineOf(syrupName);
    await user.type(line.getByRole('textbox', { name: 'Batch number' }), 'L-400');
    fireEvent.change(line.getByRole('textbox', { name: 'Expiration date' }), { target: { value: inDays(200) } });
    await user.type(line.getByRole('textbox', { name: 'Quantity' }), '12,5');
    await user.type(line.getByRole('textbox', { name: 'Purchase price' }), '35.5');
    await user.click(screen.getByRole('button', { name: 'Send to review' }));

    await waitFor(() => expect(props.closeWorkspaceWithSavedChanges).toHaveBeenCalled());
    expect(sent).toEqual([
      {
        body: {
          approvalRequired: true,
          // The only store where a receipt can go to, and the person who writes it.
          destinationUuid: 'store',
          operationDate: expect.any(Date),
          operationTypeUuid: receiptOperationTypeMock.uuid,
          remarks: '',
          responsiblePersonUuid: 'rosa',
          sourceUuid: 'diris',
          stockOperationItems: [
            {
              batchNo: 'L-400',
              expiration: inDays(200),
              purchasePrice: 35.5,
              quantity: 12.5,
              stockItemPackagingUOMUuid: 'syrup-box',
              stockItemUuid: 'syrup',
            },
          ],
        },
        method: 'POST',
        path: 'stockoperation',
      },
      { body: { name: 'SUBMIT', uuid: 'new' }, method: 'POST', path: 'stockoperationaction' },
    ]);
    expect(showSnackbar).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'success', title: 'Operation registered' }),
    );
  });

  it('asks for what is missing before it sends anything', async () => {
    const user = userEvent.setup();
    renderForm(receiptOperationTypeMock);

    await addItem(user, 'guantes', gloves.conceptName);
    await user.click(screen.getByRole('button', { name: 'Send to review' }));

    const line = lineOf(gloves.conceptName);
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Comes from' })).toBeInvalid());
    expect(line.getByRole('textbox', { name: 'Batch number' })).toBeInvalid();
    expect(line.getByRole('textbox', { name: 'Quantity' })).toBeInvalid();
    // Gloves do not expire.
    expect(line.queryByRole('textbox', { name: 'Expiration date' })).not.toBeInTheDocument();

    await user.click(line.getByRole('button', { name: `Remove ${gloves.conceptName}` }));
    expect(await screen.findByText('You must add at least one item')).toBeInTheDocument();
    expect(sent).toEqual([]);
  });

  it('does not take a batch that already expired, nor the same batch with two dates', async () => {
    const user = userEvent.setup();
    renderForm(receiptOperationTypeMock);
    await addItem(user, 'jarabe', syrupName);
    await addItem(user, 'jarabe', syrupName);

    const [first, second] = screen.getAllByRole('group', { name: syrupName }).map((line) => within(line));
    for (const line of [first, second]) {
      await user.type(line.getByRole('textbox', { name: 'Batch number' }), 'L-400');
    }
    fireEvent.change(first.getByRole('textbox', { name: 'Expiration date' }), { target: { value: inDays(0) } });
    fireEvent.change(second.getByRole('textbox', { name: 'Expiration date' }), { target: { value: inDays(200) } });
    await user.click(screen.getByRole('button', { name: 'Save draft' }));

    expect(await first.findByText('The date must be after today')).toBeInTheDocument();
    expect(second.getByText('This batch is in the list with another expiration date')).toBeInTheDocument();
    expect(sent).toEqual([]);
  });

  it('discards a batch that already expired, the first one to expire on top', async () => {
    const user = userEvent.setup();
    const { props } = renderForm(disposalOperationTypeMock);

    await addItem(user, 'jarabe', syrupName);
    const line = lineOf(syrupName);
    const batch = line.getByRole('combobox', { name: 'Batch' });
    expect(namesOfOptions(batch)).toEqual(['Choose the place first']);

    await user.selectOptions(screen.getByRole('combobox', { name: 'Place' }), 'Main Store');
    await waitFor(() =>
      expect(namesOfOptions(batch)).toEqual([
        'Choose the batch',
        expect.stringMatching(/^L-100 · Expired on .+ · 3 Box$/),
        expect.stringMatching(/^L-200 · Expires on .+ · 4 Box$/),
        expect.stringMatching(/^L-300 · Expires on .+ · 50 Box$/),
      ]),
    );
    await user.selectOptions(batch, 'expired-batch');
    await user.type(line.getByRole('textbox', { name: 'Quantity' }), '3');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Reason' }), 'Expired');
    await user.click(screen.getByRole('radio', { name: 'Complete now' }));
    await user.click(screen.getByRole('button', { name: 'Complete' }));

    await waitFor(() => expect(props.closeWorkspaceWithSavedChanges).toHaveBeenCalled());
    // An empty destination would be refused, because this type of operation has none.
    expect(sent.map(({ body }) => body)).toEqual([
      {
        approvalRequired: false,
        operationDate: expect.any(Date),
        operationTypeUuid: disposalOperationTypeMock.uuid,
        reasonUuid: 'expiry',
        remarks: '',
        responsiblePersonUuid: 'rosa',
        sourceUuid: 'store',
        stockOperationItems: [
          {
            quantity: 3,
            stockBatchUuid: 'expired-batch',
            stockItemPackagingUOMUuid: 'syrup-box',
            stockItemUuid: 'syrup',
          },
        ],
      },
      { name: 'COMPLETE', uuid: 'new' },
    ]);
  });

  it('only offers the places where the person may register that type of operation', async () => {
    privileges = mayRegisterIn('pharmacy-location');
    renderForm(disposalOperationTypeMock);

    const place = await screen.findByRole('combobox', { name: 'Place' });
    expect(namesOfOptions(place)).toEqual(['Select an option', 'Main Pharmacy']);
    expect(place).toHaveValue('pharmacy');
  });

  it('tells whoever has no place what is missing', async () => {
    privileges = [];
    renderForm(disposalOperationTypeMock);

    expect(await screen.findByText('You have no place assigned for this type of operation.')).toBeInTheDocument();
  });

  it('transfers stock to somewhere outside the facility', async () => {
    renderForm(tranferOutOperationTypeMock);

    expect(await screen.findByRole('combobox', { name: 'Comes from' })).toHaveValue('store');
    expect(namesOfOptions(screen.getByRole('combobox', { name: 'Goes to' }))).toEqual([
      'Select an option',
      'CENARES',
      'DIRIS Loreto',
    ]);
  });

  it('issues what was requested from the first batch to expire that has enough', async () => {
    const user = userEvent.setup();
    operations = { requisition };
    const { props } = renderForm(stockIssueOperationtypeMock, { stockRequisitionUuid: 'requisition' });

    expect(await screen.findByText('Attends the requisition MAI-REQ-0009')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Comes from' })).toHaveValue('store');
    expect(screen.getByRole('combobox', { name: 'Goes to' })).toHaveValue('pharmacy');
    const line = lineOf(syrupName);
    expect(await line.findByText('Requested: 5 Box')).toBeInTheDocument();
    await waitFor(() => expect(line.getByRole('combobox', { name: 'Batch' })).toHaveValue('late-batch'));

    // The person may prefer another batch: the form warns that it is not enough, and the server has the last word.
    await user.selectOptions(line.getByRole('combobox', { name: 'Batch' }), 'next-batch');
    expect(line.getByText('This batch has 4 Box')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Send to review' }));

    await waitFor(() => expect(props.closeWorkspaceWithSavedChanges).toHaveBeenCalled());
    expect(sent[0].body).toMatchObject({
      destinationUuid: 'pharmacy',
      requisitionStockOperationUuid: 'requisition',
      sourceUuid: 'store',
      stockOperationItems: [
        {
          quantity: 5,
          quantityRequested: 5,
          quantityRequestedPackagingUOMUuid: 'syrup-box',
          stockBatchUuid: 'next-batch',
        },
      ],
    });
  });

  it('lets a request leave the quantity for later', async () => {
    const user = userEvent.setup();
    const { props } = renderForm(requisitionOperationTypeMock);

    await user.selectOptions(
      await screen.findByRole('combobox', { name: 'Place that makes the request' }),
      'Main Pharmacy',
    );
    await addItem(user, 'jarabe', syrupName);
    await user.click(screen.getByRole('button', { name: 'Save draft' }));

    await waitFor(() => expect(props.closeWorkspaceWithSavedChanges).toHaveBeenCalled());
    expect(sent).toHaveLength(1);
    expect(sent[0].body).toMatchObject({ destinationUuid: 'store', sourceUuid: 'pharmacy' });
    expect(sent[0].body).toHaveProperty('stockOperationItems', [{ stockItemUuid: 'syrup' }]);
  });

  it('keeps the form open when the server stops the operation, and goes on with the same one', async () => {
    const user = userEvent.setup();
    operations = { new: disposal };
    refusals = {
      stockoperationaction: `[Item ${syrupName} batch L-200 will have a negative balance of  -2 ${boxName} after operation.]`,
    };
    const { props } = renderForm(disposalOperationTypeMock);

    await user.selectOptions(await screen.findByRole('combobox', { name: 'Place' }), 'Main Store');
    await addItem(user, 'jarabe', syrupName);
    const batch = lineOf(syrupName).getByRole('combobox', { name: 'Batch' });
    await waitFor(() => expect(namesOfOptions(batch)).toHaveLength(4));
    await user.selectOptions(batch, 'next-batch');
    await user.type(lineOf(syrupName).getByRole('textbox', { name: 'Quantity' }), '6');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Reason' }), 'Expired');
    await user.click(screen.getByRole('button', { name: 'Send to review' }));

    const notice = await findAlert('It was saved, but it could not go on');
    expect(notice).toHaveTextContent(`There is not enough ${syrupName}, batch L-200. Missing: 2 Box.`);
    expect(props.closeWorkspaceWithSavedChanges).not.toHaveBeenCalled();

    refusals = {};
    const quantity = lineOf(syrupName).getByRole('textbox', { name: 'Quantity' });
    await user.clear(quantity);
    await user.type(quantity, '4');
    await user.click(screen.getByRole('button', { name: 'Send to review' }));

    await waitFor(() => expect(props.closeWorkspaceWithSavedChanges).toHaveBeenCalled());
    expect(sent.map(({ path }) => path)).toEqual([
      'stockoperation',
      'stockoperationaction',
      'stockoperation/new',
      'stockoperationaction',
    ]);
    expect(sent[2].body).toMatchObject({ stockOperationItems: [{ uuid: 'saved-line', quantity: 4 }] });
  });

  it('keeps what was typed when nothing could be saved', async () => {
    const user = userEvent.setup();
    refusals = { stockoperation: 'You do not have permission to create this operation' };
    const { props } = renderForm(requisitionOperationTypeMock);

    await user.selectOptions(
      await screen.findByRole('combobox', { name: 'Place that makes the request' }),
      'Main Pharmacy',
    );
    await user.type(screen.getByRole('textbox', { name: /Remarks/ }), 'Para la campaña');
    await addItem(user, 'jarabe', syrupName);
    await user.click(screen.getByRole('button', { name: 'Send to review' }));

    const notice = await findAlert('The operation could not be saved');
    expect(notice).toHaveTextContent('You do not have permission for this type of operation in this place.');
    expect(screen.getByRole('textbox', { name: /Remarks/ })).toHaveValue('Para la campaña');
    expect(screen.getByRole('group', { name: syrupName })).toBeInTheDocument();
    expect(sent.map(({ path }) => path)).toEqual(['stockoperation']);
    expect(props.closeWorkspaceWithSavedChanges).not.toHaveBeenCalled();
  });

  it('removes a line from the server before it saves the rest', async () => {
    const user = userEvent.setup();
    const { props } = renderForm(receiptOperationTypeMock, {
      stockOperation: {
        ...disposal,
        uuid: 'receipt',
        destinationName: 'Main Store',
        destinationUuid: 'store',
        externalReference: 'Guía 001-4587',
        sourceName: 'DIRIS Loreto',
        sourceUuid: 'diris',
        stockOperationItems: [
          savedLine,
          { ...savedLine, uuid: 'gloves-line', stockItemName: gloves.conceptName, stockItemUuid: 'gloves' },
        ],
      } as unknown as StockOperationDTO,
    });

    await screen.findByRole('group', { name: gloves.conceptName });
    await user.click(screen.getByRole('button', { name: `Remove ${gloves.conceptName}` }));
    await user.click(screen.getByRole('button', { name: 'Save draft' }));

    await waitFor(() => expect(props.closeWorkspaceWithSavedChanges).toHaveBeenCalled());
    expect(sent.map(({ method, path }) => `${method} ${path}`)).toEqual([
      'DELETE stockoperationitem/gloves-line',
      'POST stockoperation/receipt',
    ]);
    expect(sent[1].body).toMatchObject({
      // The server erases what it does not receive.
      externalReference: 'Guía 001-4587',
      stockOperationItems: [{ uuid: 'saved-line', batchNo: 'L-200', expiration: inDays(20), quantity: 6 }],
    });
  });

  it('takes away from a batch without asking for a negative number', async () => {
    const user = userEvent.setup();
    privileges = mayRegisterIn('store-location');
    const { props } = renderForm(adjustmentOpeationTypeMock);

    await addItem(user, 'jarabe', syrupName);
    const line = lineOf(syrupName);
    const batch = line.getByRole('combobox', { name: 'Batch' });
    // Something may have been found of a batch that had run out.
    await waitFor(() =>
      expect(namesOfOptions(batch)).toContainEqual(expect.stringMatching(/^L-050 · .+ · none in this place$/)),
    );
    await user.selectOptions(batch, 'next-batch');
    await user.selectOptions(line.getByRole('combobox', { name: 'Movement' }), 'Take from the stock');
    await user.type(line.getByRole('textbox', { name: 'Quantity' }), '2');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Reason' }), 'Expired');
    await user.click(screen.getByRole('button', { name: 'Save draft' }));

    await waitFor(() => expect(props.closeWorkspaceWithSavedChanges).toHaveBeenCalled());
    expect(sent[0].body).toMatchObject({ stockOperationItems: [{ quantity: -2, stockBatchUuid: 'next-batch' }] });
  });

  it('explains why an item cannot be added', async () => {
    const user = userEvent.setup();
    renderForm(receiptOperationTypeMock);

    const search = await screen.findByRole('searchbox', { name: 'Search for an item to add it' });
    await user.type(search, '500');
    expect(
      await screen.findByText('It has no packaging units yet. Add them on the Stock items page.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /500 mg/ })).not.toBeInTheDocument();

    await user.clear(search);
    await user.type(search, 'xyz');
    expect(await screen.findByText('No item has that name.')).toBeInTheDocument();
  });

  it('does not register anything when a barcode reader sends Enter', async () => {
    const user = userEvent.setup();
    renderForm(receiptOperationTypeMock);

    await addItem(user, 'guantes', gloves.conceptName);
    await user.type(lineOf(gloves.conceptName).getByRole('textbox', { name: 'Batch number' }), 'G-7{Enter}');

    expect(sent).toEqual([]);
    expect(screen.queryByText('Required')).not.toBeInTheDocument();
  });

  it('registers the name of a responsible person who has no account', async () => {
    const user = userEvent.setup();
    const { props } = renderForm(requisitionOperationTypeMock);

    await user.selectOptions(
      await screen.findByRole('combobox', { name: 'Place that makes the request' }),
      'Main Pharmacy',
    );
    await user.click(screen.getByRole('combobox', { name: 'Responsible Person' }));
    await user.click(await screen.findByText('Another person'));
    await user.type(await screen.findByRole('textbox', { name: 'Name of the responsible person' }), 'Elena Ramos');
    await addItem(user, 'jarabe', syrupName);
    await user.click(screen.getByRole('button', { name: 'Save draft' }));

    await waitFor(() => expect(props.closeWorkspaceWithSavedChanges).toHaveBeenCalled());
    expect(sent[0].body).toMatchObject({ responsiblePersonOther: 'Elena Ramos' });
    expect(sent[0].body).not.toHaveProperty('responsiblePersonUuid');
  });

  it('warns before losing what was typed, and starts again when another operation is opened', async () => {
    const user = userEvent.setup();
    const { props, rerender } = renderForm(disposalOperationTypeMock, { formKey: 1 });
    const hasChanges = () => vi.mocked(props.promptBeforeClosing).mock.lastCall[0]();

    const remarks = await screen.findByRole('textbox', { name: /Remarks/ });
    expect(hasChanges()).toBe(false);
    await user.type(remarks, 'Cajas mojadas');
    expect(hasChanges()).toBe(true);

    rerender(<StockOperationForm {...props} formKey={2} />);
    await waitFor(() => expect(screen.getByRole('textbox', { name: /Remarks/ })).toHaveValue(''));
    expect(hasChanges()).toBe(false);
  });

  it('tells why an operation was returned', async () => {
    renderForm(disposalOperationTypeMock, {
      stockOperation: { ...disposal, returnReason: 'Falta el acta', status: 'RETURNED' },
    });

    const notice = await screen.findByText('This operation was returned to be corrected');
    expect(notice.closest('[role="status"]')).toHaveTextContent('Falta el acta');
  });

  it('only shows an operation that can no longer be changed', async () => {
    const completed: StockOperationDTO = { ...disposal, permission: null, status: 'COMPLETED' };
    operations = { new: completed };
    const { props } = renderForm(disposalOperationTypeMock, { stockOperation: completed });

    expect(await screen.findByText(syrupName)).toBeInTheDocument();
    expect(props.setTitle).toHaveBeenCalledWith('Disposal MAI-DIS-0002');
    expect(screen.queryByRole('button', { name: 'Send to review' })).not.toBeInTheDocument();
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
  });

  it('tells that the form could not be loaded instead of offering empty lists', async () => {
    mockOpenmrsFetch.mockRejectedValue(new Error('Server error'));
    renderForm(receiptOperationTypeMock);

    expect(await findAlert('The form could not be loaded')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Send to review' })).not.toBeInTheDocument();
  });
});
