import {
  type FetchResponse,
  getDefaultsFromConfigSchema,
  OpenmrsDateRangePicker,
  openmrsFetch,
  type Session,
  showModal,
  showSnackbar,
  useConfig,
  useSession,
} from '@openmrs/esm-framework';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import dayjs from 'dayjs';
import { type ComponentProps } from 'react';
import { renderWithSwr } from 'test-utils';
import { type ConfigObject, configSchema } from '../../config-schema';
import {
  APP_STOCKMANAGEMENT_STOCKITEMS,
  stockManagementItemsEditPrivilege,
  TASK_STOCKMANAGEMENT_STOCKITEMS_MUTATE,
} from '../../constants';
import { useStockTagLocations } from '../../stock-lookups/stock-lookups.resource';
import { stockItemCreatedEvent } from '../stock-items.events';
import StockItemForm from './stock-item-form.workspace';

vi.mock('../../stock-lookups/stock-lookups.resource', async () => ({
  ...(await vi.importActual('../../stock-lookups/stock-lookups.resource')),
  useStockTagLocations: vi.fn(),
}));

const mockOpenmrsFetch = vi.mocked(openmrsFetch);
const config = getDefaultsFromConfigSchema<ConfigObject>(configSchema);

/** The server writes a day as its midnight in UTC. */
const serverDay = (days: number) => `${dayjs().add(days, 'day').format('YYYY-MM-DD')}T00:00:00.000+0000`;

const withNames = (uuid: string, fullName: string, shortName: string) => ({
  uuid,
  display: fullName,
  names: [
    { conceptNameType: 'FULLY_SPECIFIED', locale: 'en', name: fullName },
    { conceptNameType: 'SHORT', locale: 'en', name: shortName },
  ],
});
const bottleName = 'Dispensing unit: Bottle';
const boxName = 'Inventory packaging unit: Box';
const catalogs: Record<string, Array<object>> = {
  [config.dispensingUnitsUUID]: [
    withNames('tablet', 'Dispensing unit: Tablet', 'Tablet'),
    withNames('bottle', bottleName, 'Bottle'),
  ],
  [config.packingUnitsUUID]: [
    withNames('box', boxName, 'Box'),
    withNames('blister', 'Inventory packaging unit: Blister', 'Blister'),
  ],
  [config.stockItemCategoryUUID]: [withNames('medicine', 'Inventory item category: Medicine', 'Medicine')],
};

const syrupName = 'PARACETAMOL 120 mg/5 mL';
const tabletsName = 'PARACETAMOL 500 mg';
const drugs = [
  { uuid: 'syrup-drug', display: syrupName, dosageForm: { uuid: 'liquid', display: 'Syrup' } },
  { uuid: 'tablets-drug', display: tabletsName, dosageForm: { uuid: 'tablet', display: 'Tablet' } },
];

const box = { uuid: 'syrup-box', factor: 24, packagingUomName: boxName, packagingUomUuid: 'box' };
const bottle = { uuid: 'syrup-bottle', factor: 1, packagingUomName: bottleName, packagingUomUuid: 'bottle' };
const syrup = {
  uuid: 'syrup',
  commonName: 'Jarabe para la fiebre',
  conceptName: 'Paracetamol',
  conceptUuid: 'paracetamol',
  defaultStockOperationsUoMUuid: 'syrup-box',
  dispensingUnitName: bottleName,
  dispensingUnitUuid: 'bottle',
  drugName: syrupName,
  drugUuid: 'syrup-drug',
  expiryNotice: 90,
  hasExpiration: true,
  packagingUnits: [box, bottle],
  purchasePrice: 35.5,
  purchasePriceUoMUuid: 'syrup-box',
  reorderLevel: 20,
  reorderLevelUoMFactor: 1,
  reorderLevelUoMUuid: 'syrup-bottle',
};

const everyWeek = { actionFrequency: 10080, enableDescendants: false, enabled: true, evaluationFrequency: 1440 };
const storeMinimum = {
  ...everyWeek,
  uuid: 'store-minimum',
  locationName: 'Main Store',
  locationUuid: 'store-location',
  name: 'Minimum in Main Store',
  quantity: 10,
  stockItemPackagingUOMUuid: 'syrup-box',
};
/** The person can see this place, but not change what there has to be in it. */
const pharmacyMinimum = {
  ...everyWeek,
  uuid: 'pharmacy-minimum',
  locationName: 'Main Pharmacy',
  locationUuid: 'pharmacy-location',
  name: 'Minimum in Main Pharmacy',
  quantity: 24,
  stockItemPackagingUOMUuid: 'syrup-bottle',
};

const inStore = { locationUuid: 'store-location', partyName: 'Main Store', partyUuid: 'store' };
const inPharmacy = { locationUuid: 'pharmacy-location', partyName: 'Main Pharmacy', partyUuid: 'pharmacy' };
const inventory = [
  { ...inStore, batchNumber: 'L-300', expiration: serverDay(400), quantity: 0, quantityFactor: '1' },
  { ...inStore, batchNumber: 'L-200', expiration: serverDay(20), quantity: 4, quantityFactor: '24' },
  { ...inStore, batchNumber: 'L-100', expiration: serverDay(-30), quantity: 1, quantityFactor: '24' },
  { ...inPharmacy, batchNumber: 'L-200', expiration: serverDay(20), quantity: 30, quantityFactor: '1' },
].map((row) => ({
  ...row,
  quantityUoM: row.quantityFactor === '1' ? bottleName : boxName,
  stockBatchUuid: row.batchNumber,
  stockItemUuid: 'syrup',
}));

const issue = {
  expiration: serverDay(20),
  isPatientTransaction: false,
  operationDestinationPartyName: 'Main Pharmacy',
  operationSourcePartyName: 'Main Store',
  packagingUomFactor: '24',
  packagingUomName: boxName,
  stockBatchNo: 'L-200',
  stockOperationNumber: 'MAI-SI-0031',
  stockOperationTypeName: 'Stock Issue',
  stockOperationUuid: 'issue',
};
const movements = [
  {
    ...inPharmacy,
    uuid: 'delivery',
    dateCreated: '2026-12-22T20:15:00.000+0000',
    expiration: serverDay(20),
    isPatientTransaction: true,
    packagingUomFactor: '1',
    packagingUomName: bottleName,
    patientUuid: 'patient',
    quantity: -2,
    stockBatchNo: 'L-200',
  },
  { ...inPharmacy, ...issue, uuid: 'arrival', dateCreated: '2026-12-21T15:00:00.000+0000', quantity: 1.5 },
  { ...inStore, ...issue, uuid: 'departure', dateCreated: '2026-12-21T15:00:00.000+0000', quantity: -1.5 },
];

/** What the server says of the item when it is asked for it. */
let item: object = syrup;
let minimums: Array<object> = [];
/** What the server answers instead of doing what it is asked, by the address that receives it. */
let refusals: Record<string, string> = {};
let sent: Array<{ body?: unknown; method: string; path: string }> = [];
let registeredUnits = 0;

const answer = (url: string): unknown => {
  const { pathname, searchParams } = new URL(url, globalThis.location.origin);
  const path = pathname.replace('/ws/rest/v1/', '').replace('stockmanagement/', '');

  switch (path) {
    case 'drug':
      return { results: drugs.filter(({ display }) => display.toLowerCase().includes(searchParams.get('q') ?? '')) };
    case 'party':
      return {
        results: [
          { uuid: 'store', locationUuid: 'store-location', name: 'Main Store' },
          { uuid: 'pharmacy', locationUuid: 'pharmacy-location', name: 'Main Pharmacy' },
          { uuid: 'ward', locationUuid: 'ward-location', name: 'Ward' },
        ],
      };
    case 'session':
      return {
        privileges: [
          { ...inStore, privilege: TASK_STOCKMANAGEMENT_STOCKITEMS_MUTATE },
          { ...inStore, privilege: APP_STOCKMANAGEMENT_STOCKITEMS },
          { ...inPharmacy, privilege: APP_STOCKMANAGEMENT_STOCKITEMS },
        ],
      };
    case 'stockitem':
      return { results: searchParams.get('drugUuid') === syrup.drugUuid ? [syrup] : [] };
    case 'stockitem/syrup':
      return item;
    case 'stockiteminventory':
      return { results: inventory };
    case 'stockitemreference':
      return {
        results: [{ uuid: 'code', referenceCode: '04523', stockSourceName: 'CENARES', stockSourceUuid: 'cenares' }],
      };
    case 'stockitemtransaction': {
      const partyUuid = searchParams.get('partyUuid');
      const results = movements.filter((movement) => !partyUuid || movement.partyUuid === partyUuid);
      return { results, totalCount: results.length };
    }
    case 'stockoperationtype':
      return { results: [] };
    case 'stockrule':
      return { results: minimums };
    case 'stocksource':
      return {
        results: [
          { uuid: 'cenares', name: 'CENARES' },
          { uuid: 'diris', name: 'DIRIS Loreto' },
        ],
      };
    default:
      return { uuid: path, setMembers: catalogs[path.replace('concept/', '')] ?? [] };
  }
};

/** What the server gives back of something that it saved. */
const accept = (path: string, body: unknown) => {
  if (path === 'stockitempackaginguom') {
    registeredUnits += 1;
    return { uuid: `unit-${registeredUnits}` };
  }
  return { ...(body as object), uuid: path.split('/')[1] ?? `new-${path}` };
};

type FormProps = ComponentProps<typeof StockItemForm>;

const renderForm = (stockItemUuid?: string) => {
  const props: FormProps = {
    closeWorkspace: vi.fn(),
    closeWorkspaceWithSavedChanges: vi.fn(),
    promptBeforeClosing: vi.fn(),
    setTitle: vi.fn(),
    stockItemUuid,
  };
  return { ...renderWithSwr(<StockItemForm {...props} />), props };
};

const signInWith = (...privileges: Array<string>) =>
  vi.mocked(useSession).mockReturnValue({
    authenticated: true,
    sessionId: 'session',
    user: { uuid: 'rosa', display: 'rquispe', privileges: privileges.map((display) => ({ display })) },
  } as unknown as Session);

const getField = (name: string) => screen.getByRole('textbox', { name });
const getSelect = (name: string) => screen.getByRole('combobox', { name });
const press = (user: UserEvent, name: string) => user.click(screen.getByRole('button', { name }));

const chooseProduct = async (user: UserEvent, typed: string, name: string) => {
  await user.type(await screen.findByRole('combobox', { name: 'Product' }), typed);
  await user.click(await screen.findByText(name));
};

const findAlert = async (title: string) => (await screen.findByText(title)).closest<HTMLElement>('[role="alert"]');

const getPaths = () => sent.map(({ method, path }) => `${method} ${path}`);

/** What was asked for in the last request of a list. */
const getLastQuery = (resource: string) => {
  const url = mockOpenmrsFetch.mock.calls
    .map(([requested]) => String(requested))
    .filter((requested) => requested.includes(`/${resource}?`))
    .at(-1);
  return new URL(url ?? '', globalThis.location.origin).searchParams;
};

describe('StockItemForm', () => {
  beforeEach(() => {
    item = syrup;
    minimums = [storeMinimum, pharmacyMinimum];
    refusals = {};
    registeredUnits = 0;
    sent = [];
    vi.mocked(useConfig<ConfigObject>).mockReturnValue(config);
    signInWith(stockManagementItemsEditPrivilege);
    vi.mocked(useStockTagLocations).mockReturnValue({
      error: undefined,
      isLoading: false,
      stockLocations: [
        { id: 'store-location', name: 'Main Store', resourceType: 'Location' },
        { id: 'pharmacy-location', name: 'Main Pharmacy', resourceType: 'Location' },
      ],
    });
    mockOpenmrsFetch.mockImplementation(async (url: string, init) => {
      const path = url.split('/stockmanagement/')[1];
      if (init?.method !== 'POST' && init?.method !== 'DELETE') {
        return { data: answer(url) } as FetchResponse;
      }
      sent.push({ body: init.body, method: init.method, path });
      if (refusals[path]) {
        throw Object.assign(new Error('Refused'), { responseBody: { error: { message: refusals[path] } } });
      }
      return { data: accept(path, init.body) } as FetchResponse;
    });
  });

  describe('for a new item', () => {
    const fillTablets = async (user: UserEvent) => {
      await chooseProduct(user, 'paracetamol', tabletsName);
      await press(user, 'Add a package');
      await user.selectOptions(getSelect('Package'), 'Box');
      await user.type(getField('How many it holds (Tablet)'), '100');
      await press(user, 'Add a minimum');
      await user.type(getField('Minimum'), '2');
      await user.selectOptions(getSelect('Unit'), 'Box × 100');
    };

    it('registers its single unit, its boxes and everything that is said in them', async () => {
      const user = userEvent.setup();
      const onCreated = vi.fn();
      globalThis.addEventListener(stockItemCreatedEvent, onCreated, { once: true });
      const { props } = renderForm();

      await fillTablets(user);
      // The catalog says that this drug comes in tablets, and there is a single place whose minimum can be changed.
      expect(getSelect('Dispensing unit')).toHaveValue('tablet');
      expect(getSelect('Place')).toHaveValue('store-location');
      await user.selectOptions(getSelect('Usual package (optional)'), 'Box × 100');
      await user.type(getField('Purchase price (optional)'), '35,5');
      await user.selectOptions(getSelect('Unit of the price'), 'Box × 100');
      await user.type(getField('Reorder level (optional)'), '500');
      await user.selectOptions(getSelect('Unit of the level'), 'Tablet');
      await press(user, 'Add a code');
      await user.selectOptions(getSelect('Supplier'), 'CENARES');
      await user.type(getField('Code'), ' 04523 ');
      await press(user, 'Save');

      await waitFor(() => expect(props.closeWorkspaceWithSavedChanges).toHaveBeenCalled());
      const details = {
        acronym: null,
        categoryUuid: null,
        commonName: null,
        dispensingUnitUuid: 'tablet',
        expiryNotice: null,
        hasExpiration: true,
        preferredVendorUuid: null,
      };
      const stockItemUuid = 'new-stockitem';
      expect(sent).toEqual([
        { body: { ...details, drugUuid: 'tablets-drug' }, method: 'POST', path: 'stockitem' },
        {
          body: { factor: 1, packagingUomUuid: 'tablet', stockItemUuid },
          method: 'POST',
          path: 'stockitempackaginguom',
        },
        {
          body: { factor: 100, packagingUomUuid: 'box', stockItemUuid },
          method: 'POST',
          path: 'stockitempackaginguom',
        },
        {
          body: {
            ...details,
            defaultStockOperationsUoMUuid: 'unit-2',
            dispensingUnitPackagingUoMUuid: 'unit-1',
            purchasePrice: 35.5,
            purchasePriceUoMUuid: 'unit-2',
            reorderLevel: 500,
            reorderLevelUoMUuid: 'unit-1',
          },
          method: 'POST',
          path: `stockitem/${stockItemUuid}`,
        },
        {
          body: { referenceCode: '04523', stockItemUuid, stockSourceUuid: 'cenares' },
          method: 'POST',
          path: 'stockitemreference',
        },
        {
          body: {
            ...everyWeek,
            locationUuid: 'store-location',
            name: 'Minimum in Main Store',
            quantity: 2,
            stockItemPackagingUOMUuid: 'unit-2',
            stockItemUuid,
          },
          method: 'POST',
          path: 'stockrule',
        },
      ]);
      expect(onCreated).toHaveBeenCalledTimes(1);
      expect(showSnackbar).toHaveBeenCalledWith({ kind: 'success', subtitle: tabletsName, title: 'Item saved' });
    });

    it('goes on from where it stopped when the server refuses a part', async () => {
      const user = userEvent.setup();
      refusals = { stockrule: 'User has no rights to update stock rule' };
      const { props } = renderForm();

      await fillTablets(user);
      await press(user, 'Save');

      expect(await findAlert('The item is registered, but part of it could not be saved')).toHaveTextContent(
        'You do not have permission to change the minimum of this place.',
      );
      expect(props.closeWorkspaceWithSavedChanges).not.toHaveBeenCalled();
      expect(getField('Minimum')).toHaveValue('2');

      refusals = {};
      sent = [];
      await press(user, 'Save');

      await waitFor(() => expect(props.closeWorkspaceWithSavedChanges).toHaveBeenCalled());
      expect(getPaths()).toEqual(['POST stockitem/new-stockitem', 'POST stockrule']);
    });

    it('does not register again a product that is in the inventory', async () => {
      const user = userEvent.setup();
      renderForm();

      await chooseProduct(user, 'paracetamol', syrupName);

      expect(
        await screen.findByText('It is already in the inventory. Open it from the list to change it.'),
      ).toBeInTheDocument();
      // Nothing in the catalog says in which unit a syrup is handed over.
      await user.selectOptions(getSelect('Dispensing unit'), 'Bottle');
      await press(user, 'Save');
      await waitFor(() => expect(getSelect('Product')).toHaveFocus());
      expect(sent).toEqual([]);
    });

    it('explains why a product whose item was deleted is refused', async () => {
      const user = userEvent.setup();
      refusals = { stockitem: 'Stock item associated with the drug already exists' };
      renderForm();

      await chooseProduct(user, 'paracetamol', tabletsName);
      await press(user, 'Save');

      expect(await findAlert('The item could not be saved')).toHaveTextContent('or had one that was deleted');
      expect(screen.getByRole('combobox', { name: 'Product' })).toHaveValue(tabletsName);
    });

    it('asks for what is missing before it sends anything', async () => {
      const user = userEvent.setup();
      renderForm();

      await user.type(await screen.findByRole('textbox', { name: 'Purchase price (optional)' }), '12');
      await user.type(getField('Days of notice before it expires (optional)'), '1,5');
      await press(user, 'Add a package');
      await press(user, 'Save');

      await waitFor(() => expect(getSelect('Dispensing unit')).toBeInvalid());
      expect(getSelect('Package')).toBeInvalid();
      expect(getField('How many it holds')).toBeInvalid();
      expect(screen.getByText('Choose the unit')).toBeInTheDocument();
      expect(screen.getByText('Type a whole number between 1 and 3650')).toBeInTheDocument();
      expect(sent).toEqual([]);
    });

    it('does not take the same package twice', async () => {
      const user = userEvent.setup();
      renderForm();

      await fillTablets(user);
      await press(user, 'Add a package');
      await user.selectOptions(screen.getAllByRole('combobox', { name: 'Package' })[1], 'Box');
      await user.type(screen.getAllByRole('textbox', { name: 'How many it holds (Tablet)' })[1], '100');
      await press(user, 'Save');

      expect(await screen.findAllByText('This package is already in the list')).toHaveLength(2);
      expect(sent).toEqual([]);
    });
  });

  describe('for a registered item', () => {
    it('leaves its units, its minimums and its codes as they were when only its name changes', async () => {
      const user = userEvent.setup();
      const { props } = renderForm('syrup');

      const commonName = await screen.findByRole('textbox', { name: 'Common name (optional)' });
      await user.clear(commonName);
      await user.type(commonName, 'Paracetamol jarabe');
      await press(user, 'Save');

      await waitFor(() => expect(props.closeWorkspaceWithSavedChanges).toHaveBeenCalled());
      expect(sent).toEqual([
        {
          body: {
            acronym: null,
            categoryUuid: null,
            commonName: 'Paracetamol jarabe',
            defaultStockOperationsUoMUuid: 'syrup-box',
            dispensingUnitPackagingUoMUuid: 'syrup-bottle',
            dispensingUnitUuid: 'bottle',
            expiryNotice: 90,
            hasExpiration: true,
            preferredVendorUuid: null,
            purchasePrice: 35.5,
            purchasePriceUoMUuid: 'syrup-box',
            reorderLevel: 20,
            reorderLevelUoMUuid: 'syrup-bottle',
          },
          method: 'POST',
          path: 'stockitem/syrup',
        },
      ]);
    });

    it('gives a single unit to an item that only had boxes, so that nobody hands over a box for a bottle', async () => {
      const user = userEvent.setup();
      item = { ...syrup, packagingUnits: [box], reorderLevelUoMUuid: 'syrup-box' };
      renderForm('syrup');

      await user.type(await screen.findByRole('textbox', { name: 'Acronym (optional)' }), 'PCT');
      await press(user, 'Save');

      await waitFor(() => expect(getPaths()).toContain('POST stockitem/syrup'));
      expect(sent[0]).toEqual({
        body: { factor: 1, packagingUomUuid: 'bottle', stockItemUuid: 'syrup' },
        method: 'POST',
        path: 'stockitempackaginguom',
      });
      expect(sent[1].body).toMatchObject({ dispensingUnitPackagingUoMUuid: 'unit-1' });
    });

    it('asks again for every unit that was said in the package that is removed', async () => {
      const user = userEvent.setup();
      const { props } = renderForm('syrup');

      await user.click(await screen.findByRole('button', { name: 'Remove Box × 24' }));
      await press(user, 'Save');

      expect(await screen.findByText('Choose the unit')).toBeInTheDocument();
      expect(getSelect('Unit')).toBeInvalid();
      // The level was said in bottles, and they are still there.
      expect(getSelect('Unit of the level')).toHaveValue('single');
      expect(sent).toEqual([]);

      await user.selectOptions(getSelect('Unit of the price'), 'Bottle');
      await user.selectOptions(getSelect('Unit'), 'Bottle');
      await press(user, 'Save');

      await waitFor(() => expect(props.closeWorkspaceWithSavedChanges).toHaveBeenCalled());
      expect(getPaths()).toEqual([
        'POST stockitem/syrup',
        'POST stockrule/store-minimum',
        'DELETE stockitempackaginguom/syrup-box',
      ]);
      expect(sent[0].body).toMatchObject({
        defaultStockOperationsUoMUuid: null,
        purchasePriceUoMUuid: 'syrup-bottle',
      });
    });

    it('only lets each person change the minimums of their places', async () => {
      renderForm('syrup');

      expect(await screen.findByText('Main Pharmacy: 24 Bottle')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Remove Main Pharmacy' })).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Remove Main Store' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Add a minimum' })).not.toBeInTheDocument();
    });

    it('keeps a package while a minimum that is not theirs is said in it', async () => {
      minimums = [{ ...pharmacyMinimum, stockItemPackagingUOMUuid: 'syrup-box' }];
      renderForm('syrup');

      expect(
        await screen.findByText('Box × 24 · Used in the minimum of a place that is not yours'),
      ).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Remove Box × 24' })).not.toBeInTheDocument();
    });

    it('keeps what is typed while the person looks at the stock', async () => {
      const user = userEvent.setup();
      renderForm('syrup');

      await user.type(await screen.findByRole('textbox', { name: 'Acronym (optional)' }), 'PCT');
      await user.click(screen.getByRole('tab', { name: 'Stock' }));
      expect(await screen.findByRole('table', { name: 'Stock' })).toBeInTheDocument();
      await user.click(screen.getByRole('tab', { name: 'Details' }));

      expect(getField('Acronym (optional)')).toHaveValue('PCT');
    });

    it('only shows its stock and its movements to whoever cannot change it', async () => {
      signInWith();
      renderForm('syrup');

      expect(await screen.findByRole('table', { name: 'Stock' })).toBeInTheDocument();
      expect(screen.getAllByRole('tab').map(({ textContent }) => textContent)).toEqual(['Stock', 'Movements']);
      expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
    });
  });

  describe('for the stock of an item', () => {
    beforeEach(() => signInWith());

    const getRows = () =>
      screen
        .getAllByRole('row')
        .slice(1)
        .map((row) =>
          within(row)
            .getAllByRole('cell')
            .map(({ textContent }) => textContent),
        );

    it('says what can be used, what expired and where there is less than there has to be', async () => {
      renderForm('syrup');

      expect(
        await screen.findByText('Available: 126 Bottle · Expired: 24 Bottle · Reorder level: 20 Bottle'),
      ).toBeInTheDocument();
      // What expired goes first, and the batch that ran out is not there.
      await waitFor(() =>
        expect(getRows().map(([place, quantity, batch]) => [place, quantity, batch])).toEqual([
          ['Main Store', '1 Box24 Bottle', 'L-100'],
          ['Main Store', '4 Box96 Bottle', 'L-200'],
          ['Main Pharmacy', '30 Bottle', 'L-200'],
        ]),
      );
      const [expired, usable] = getRows();
      expect(expired[3]).toContain('Expired');
      expect(usable[3]).not.toContain('Expired');

      const notice = screen.getByText('Main Store has less than its minimum').closest('[role="status"]');
      expect(notice).toHaveTextContent('Left: 96 Bottle. Minimum: 240 Bottle.');
      expect(screen.queryByText('Main Pharmacy has less than its minimum')).not.toBeInTheDocument();
    });

    it('does not guess how much a minimum is when its package is gone', async () => {
      minimums = [{ ...storeMinimum, quantity: 1000, stockItemPackagingUOMUuid: 'removed-box' }];
      renderForm('syrup');

      expect(await screen.findByRole('table', { name: 'Stock' })).toBeInTheDocument();
      expect(screen.queryByText('Main Store has less than its minimum')).not.toBeInTheDocument();
    });

    it('can show a single place', async () => {
      const user = userEvent.setup();
      renderForm('syrup');

      await user.selectOptions(await screen.findByRole('combobox', { name: 'Place' }), 'Main Pharmacy');

      await waitFor(() => expect(getRows().map(([, quantity]) => quantity)).toEqual(['30 Bottle']));
    });
  });

  describe('for the movements of an item', () => {
    beforeEach(() => signInWith());

    const openMovements = async (user: UserEvent) => {
      renderForm('syrup');
      await user.click(await screen.findByRole('tab', { name: 'Movements' }));
      return screen.findByRole('table', { name: 'Movements' });
    };

    it('says what came in and what went out, and never to which patient', async () => {
      const user = userEvent.setup();
      const table = await openMovements(user);

      expect(await within(table).findAllByRole('button', { name: 'MAI-SI-0031' })).toHaveLength(2);
      const [, delivery, arrival, departure] = within(table).getAllByRole('row');
      await waitFor(() => expect(delivery).toHaveTextContent('-2 Bottle'));
      expect(delivery).toHaveTextContent('Delivery to a patient');
      expect(arrival).toHaveTextContent('+1.5 Box');
      expect(arrival).toHaveTextContent('From Main Store');
      expect(departure).toHaveTextContent('-1.5 Box');
      expect(departure).toHaveTextContent('To Main Pharmacy');
    });

    it('asks the server for one place and for whole days', async () => {
      const user = userEvent.setup();
      await openMovements(user);

      // The ward keeps stock of nobody who signed in.
      const places = within(screen.getByRole('combobox', { name: 'Place' })).getAllByRole('option');
      expect(places.map(({ textContent }) => textContent)).toEqual(['Any', 'Main Store', 'Main Pharmacy']);
      await user.selectOptions(screen.getByRole('combobox', { name: 'Place' }), 'Main Pharmacy');
      await waitFor(() => expect(screen.queryByText('To Main Pharmacy')).not.toBeInTheDocument());

      act(() => {
        vi.mocked(OpenmrsDateRangePicker).mock.lastCall[0].onChange([new Date(2026, 11, 1), new Date(2026, 11, 21)]);
      });

      await waitFor(() => expect(getLastQuery('stockitemtransaction').has('dateMin')).toBe(true));
      const query = getLastQuery('stockitemtransaction');
      expect(query.get('dateMin')).toBe(new Date(2026, 11, 1).toISOString());
      expect(query.get('dateMax')).toBe(new Date(2026, 11, 21, 23, 59, 59, 999).toISOString());
      expect(query.get('partyUuid')).toBe('pharmacy');
      expect(query.get('stockItemUuid')).toBe('syrup');
    });

    it('opens the stock card of the place in sight', async () => {
      const user = userEvent.setup();
      await openMovements(user);

      await user.selectOptions(screen.getByRole('combobox', { name: 'Place' }), 'Main Pharmacy');
      await press(user, 'Stock card');

      expect(showModal).toHaveBeenCalledWith(
        'stock-card-modal',
        expect.objectContaining({
          days: null,
          itemName: syrupName,
          itemUuid: 'syrup',
          partyUuid: 'pharmacy',
          unit: 'Bottle',
        }),
      );
    });
  });
});
