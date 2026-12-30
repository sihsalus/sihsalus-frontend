import {
  type FetchResponse,
  getDefaultsFromConfigSchema,
  OpenmrsDateRangePicker,
  openmrsFetch,
  type Session,
  showSnackbar,
  useConfig,
  useLayoutType,
  usePatient,
  useSession,
} from '@openmrs/esm-framework';
import {
  getDrugOrderByUuid,
  getPatientChartStore,
  labGroupUuids,
  type Order,
  type OrderBasketItem,
  useLaunchWorkspaceRequiringVisit,
  usePatientOrders,
} from '@openmrs/esm-patient-common-lib';
import { _resetOrderBasketStore, orderBasketStore } from '@openmrs/esm-patient-common-lib/src/orders/store';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useReactToPrint } from 'react-to-print';
import { mockOrders, mockSessionDataResponse, renderWithSwr } from 'test-utils';
import type { Mock } from 'vitest';

import spanishTexts from '../../translations/es.json';
import { type ConfigObject, configSchema } from '../config-schema';
import OrderDetailsTable from './orders-details-table.component';

vi.mock('react-to-print', () => ({ useReactToPrint: vi.fn() }));

vi.mock('@openmrs/esm-patient-common-lib', async () => ({
  ...(await vi.importActual('@openmrs/esm-patient-common-lib')),
  getDrugOrderByUuid: vi.fn(),
  useLaunchWorkspaceRequiringVisit: vi.fn(),
  usePatientOrders: vi.fn(),
}));

const mockGetDrugOrderByUuid = getDrugOrderByUuid as Mock;
const launchOrderBasket = vi.fn();
const launchCancellation = vi.fn();

const orderBasketWindow = 'app:hoja.clinica.canastaOrdenes';
const ordersEdit = 'app:hoja.clinica.ordenes.editar';
const medicationsEdit = 'app:hoja.clinica.medicamentos.editar';

const patientUuid = 'ae493d14-c793-4fce-8f1d-6f0cc6ad0010';
const patient = {
  id: patientUuid,
  birthDate: '1990-05-10',
  gender: 'female',
  identifier: [
    {
      type: { coding: [{ code: '05a29f94-c0ed-11e2-94be-8c13b969e334' }], text: 'HC' },
      use: 'official',
      value: '100014M',
    },
  ],
  name: [{ family: 'Quispe', given: ['Ana'], text: 'Ana Quispe', use: 'usual' }],
} as unknown as fhir.Patient;

// The medication of the sample expired in 2024.
const [medication, bloodTest] = mockOrders.map((order) => ({
  ...order,
  autoExpireDate: null,
})) as unknown as Array<Order>;
const medicationName = 'Permethrin: 1.0 Ampule(s) Oral Once daily 1 Days take after eating';
const xRay = {
  ...bloodTest,
  uuid: 'x-ray',
  concept: { uuid: 'x-ray-concept', display: 'Chest X-ray' },
  display: 'Chest X-ray',
  orderNumber: 'ORD-500',
  orderType: { ...bloodTest.orderType, uuid: 'f9c5d0b8-8b5a-11e5-8e9b-12345678a01a', display: 'Radiology Order' },
  type: 'order',
} as Order;

/** One each day from December 1 to 12: they do not fit on a page. */
const manyTests = Array.from({ length: 12 }, (_, index) => {
  const day = String(index + 1).padStart(2, '0');
  return {
    ...bloodTest,
    uuid: `test-${day}`,
    concept: { uuid: `concept-${day}`, display: `Test ${day}` },
    dateActivated: `2026-12-${day}T15:00:00.000+0000`,
    display: `Test ${day}`,
    orderNumber: `ORD-${day}`,
  } as Order;
});

function signInWith(privileges: Array<string>, changes: Partial<Session> = {}) {
  const session = mockSessionDataResponse.data;
  vi.mocked(useSession).mockReturnValue({
    ...session,
    ...changes,
    user: { ...session.user, privileges: privileges.map((display) => ({ display, uuid: display })) },
  } as unknown as Session);
}

const table = <OrderDetailsTable patientUuid={patientUuid} showAddButton showPrintButton title="Orders" />;

function renderTable(orders?: Array<Order>, error?: Error) {
  vi.mocked(usePatientOrders).mockReturnValue({ data: orders, error } as ReturnType<typeof usePatientOrders>);
  return renderWithSwr(table);
}

const getRow = (orderNumber: string) => screen.getByRole('row', { name: new RegExp(orderNumber) });
const getNames = () =>
  screen
    .queryAllByRole('row')
    .slice(1)
    .map((row) => within(row).getAllByRole('cell')[1].firstChild?.textContent);
const getFilter = (name: string) => screen.getByRole('combobox', { name });
const getDetail = (term: string) => screen.getByText(term).nextElementSibling;
const getPrintButton = () => screen.getByRole('button', { name: /^Print/ });
const chooseDays = (...days: [Date | null, Date | null]) =>
  act(() => vi.mocked(OpenmrsDateRangePicker).mock.lastCall[0].onChange(days));

const getBasket = () => orderBasketStore.getState().items[patientUuid] ?? {};
const putInBasket = (group: string, order: object) =>
  orderBasketStore.setState({ items: { [patientUuid]: { [group]: [order as OrderBasketItem] } } });

const user = userEvent.setup();
const openMenu = () => user.click(screen.getByRole('button', { name: /^More options/ }));
const getOption = (name: string) => screen.getByText(name).closest('button');
async function choose(name: string) {
  await openMenu();
  await user.click(getOption(name));
}

beforeEach(() => {
  _resetOrderBasketStore();
  getPatientChartStore().setState({ mutateVisitContext: null, patient: null, patientUuid, visitContext: null });
  signInWith([orderBasketWindow, ordersEdit, medicationsEdit]);
  vi.mocked(openmrsFetch).mockReset();
  vi.mocked(useConfig<ConfigObject>).mockReturnValue(getDefaultsFromConfigSchema(configSchema));
  vi.mocked(useLayoutType).mockReturnValue('small-desktop');
  vi.mocked(usePatient).mockReturnValue({ error: null, isLoading: false, patient, patientUuid });
  vi.mocked(useReactToPrint).mockReset();
  mockGetDrugOrderByUuid.mockReset().mockResolvedValue({ data: medication });
  (useLaunchWorkspaceRequiringVisit as Mock).mockImplementation((workspace: string) =>
    workspace === 'order-basket' ? launchOrderBasket : launchCancellation,
  );
});

describe('the list', () => {
  it('waits for the orders', () => {
    renderTable();

    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    expect(screen.queryByText(/there are no orders/i)).not.toBeInTheDocument();
  });

  it('does not say that a patient has no orders when they could not be read', () => {
    renderTable(undefined, new Error('private detail'));

    expect(screen.getByText(/there was a problem displaying this information/i)).toBeInTheDocument();
    expect(screen.queryByText(/there are no orders/i)).not.toBeInTheDocument();
  });

  it('keeps the orders when a later reading fails, and warns that they may be out of date', () => {
    renderTable([bloodTest], new Error('private detail'));

    expect(getNames()).toEqual(['Serum chloride']);
    expect(screen.getByText('The list could not be updated. It may be out of date.')).toBeInTheDocument();
    expect(screen.queryByText(/private detail/)).not.toBeInTheDocument();
  });

  it('offers to record the first order of a patient', async () => {
    renderTable([]);

    await user.click(screen.getByRole('button', { name: /record orders/i }));

    expect(launchOrderBasket).toHaveBeenCalledExactlyOnceWith();
  });

  it('shows what was ordered, where it is, its priority, when and by whom', () => {
    renderTable([medication]);

    const [, ...cells] = within(getRow('ORD-321')).getAllByRole('cell');
    expect(cells.slice(0, 4).map(({ textContent }) => textContent)).toEqual([
      `${medicationName}Medication orders · ORD-321`,
      'Pending',
      'Rutina',
      expect.stringMatching(/^22-Nov-2024.*Super User$/),
    ]);
  });

  it('puts the same values below the name of the order where the columns do not fit', () => {
    vi.mocked(useLayoutType).mockReturnValue('phone');
    renderTable([bloodTest]);

    expect(screen.getAllByRole('columnheader').map(({ textContent }) => textContent)).toEqual([
      'Details',
      'Order',
      'Options',
    ]);
    expect(getRow('ORD-197')).toHaveTextContent(/Serum chloride.*Pending.*Rutina.*20-Nov-2022.*Jane Nurse/);
  });

  it('names the type of an order as the configuration does, not as the server', () => {
    renderTable([xRay]);

    expect(getRow('ORD-500')).toHaveTextContent('Medical imaging orders · ORD-500');
    expect(within(getFilter('Order type')).getByText('Medical imaging orders')).toBeInTheDocument();
    expect(screen.queryByText(/radiology order/i)).not.toBeInTheDocument();
    expect(spanishTexts['Medical imaging orders']).toBe('Órdenes de imágenes médicas');
  });

  it('shows what the professional wrote, never the internal mark of the priority', async () => {
    renderTable([
      {
        ...xRay,
        instructions: 'Fasting ||priorityUuid:e724bdb6-2c75-4b6f-a00c-d43f2c372974||',
        orderReasonNonCoded: 'Pneumonia',
        urgency: 'STAT',
      },
    ]);
    expect(within(getRow('ORD-500')).getByText('Emergencia')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Details of Chest X-ray' }));

    expect(getDetail('Presumptive diagnosis')).toHaveTextContent('Pneumonia');
    expect(getDetail('Instructions')).toHaveTextContent(/^Fasting$/);
    expect(screen.queryByText(/priorityUuid/)).not.toBeInTheDocument();
  });

  it('says how to take a medication, and why it was cancelled', async () => {
    renderTable([{ ...medication, fulfillerComment: 'Allergy', fulfillerStatus: 'DECLINED' }]);

    await user.click(screen.getByRole('button', { name: `Details of ${medicationName}` }));

    expect(getDetail('Dose')).toHaveTextContent('1 Ampule(s) · Oral · Once daily · for 1 Days · take after eating');
    expect(getDetail('Indication')).toHaveTextContent('hyper tension');
    expect(getDetail('Reason for cancellation')).toHaveTextContent('Allergy');
  });
});

describe('sorting', () => {
  it('starts with the newest, and sorts the orders of every page', async () => {
    renderTable(manyTests);
    expect(getNames()).toEqual(
      ['12', '11', '10', '09', '08', '07', '06', '05', '04', '03'].map((day) => `Test ${day}`),
    );

    const sortByName = screen.getByRole('button', { name: 'Order' });
    await user.click(sortByName);
    expect(getNames().slice(0, 3)).toEqual(['Test 01', 'Test 02', 'Test 03']);
    expect(sortByName.closest('th')).toHaveAttribute('aria-sort', 'ascending');

    await user.click(sortByName);
    expect(getNames().slice(0, 3)).toEqual(['Test 12', 'Test 11', 'Test 10']);
    expect(sortByName.closest('th')).toHaveAttribute('aria-sort', 'descending');
  });

  it('puts first what still has to be attended to, or the most urgent', async () => {
    const attended = { ...medication, fulfillerStatus: 'COMPLETED' } as Order;
    const urgent = { ...xRay, fulfillerStatus: 'RECEIVED', urgency: 'STAT' } as Order;
    renderTable([attended, urgent, bloodTest]);

    await user.click(screen.getByRole('button', { name: 'Status' }));
    expect(getNames()).toEqual(['Serum chloride', 'Chest X-ray', medicationName]);

    await user.click(screen.getByRole('button', { name: 'Priority' }));
    expect(getNames()[0]).toBe('Chest X-ray');
  });
});

describe('search and filters', () => {
  it('finds an order of any page, and shows every order again', async () => {
    renderTable(manyTests);
    expect(screen.getByText('12 orders')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument();

    await user.type(screen.getByRole('searchbox', { name: 'Search orders' }), 'test 01');
    expect(getNames()).toEqual(['Test 01']);
    expect(screen.getByText('1 of 12 orders')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.getByRole('searchbox')).toHaveValue('');
    expect(getNames()).toHaveLength(10);
    // The button is not there any more.
    expect(screen.getByText('12 orders')).toHaveFocus();
  });

  it.each([
    ['Order type', 'Medical imaging orders', 'Chest X-ray'],
    ['Status', 'Completed', 'Serum chloride'],
    ['Priority', 'Urgente', medicationName],
  ])('filters by %s', async (name, option, expected) => {
    renderTable([{ ...medication, urgency: 'STAT' }, { ...bloodTest, fulfillerStatus: 'COMPLETED' }, xRay]);

    await user.selectOptions(getFilter(name), option);
    expect(getNames()).toEqual([expected]);

    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(getFilter(name)).toHaveValue('');
    expect(getNames()).toHaveLength(3);
  });

  it('offers only what the orders of the patient have', () => {
    renderTable([bloodTest]);

    expect(
      within(getFilter('Status'))
        .getAllByRole('option')
        .map(({ textContent }) => textContent),
    ).toEqual(['Any', 'Pending']);
    expect(screen.queryByRole('combobox', { name: 'Test group' })).not.toBeInTheDocument();
  });

  it('filters by type and days at the same time, also the orders that already ended', async () => {
    const [first, second] = manyTests;
    renderTable([first, { ...second, fulfillerStatus: 'COMPLETED' }, { ...xRay, dateActivated: second.dateActivated }]);
    await user.selectOptions(getFilter('Order type'), 'Laboratory orders');

    // Somebody is still typing the year, or the last day.
    chooseDays(new Date(202, 11, 2), new Date(202, 11, 3));
    chooseDays(new Date(2026, 11, 2), null);
    expect(getNames()).toEqual(['Test 02', 'Test 01']);

    chooseDays(new Date(2026, 11, 2), new Date(2026, 11, 3));
    expect(getNames()).toEqual(['Test 02']);

    chooseDays(null, null);
    expect(getNames()).toEqual(['Test 02', 'Test 01']);
  });

  it('filters the laboratory orders by the group that contains the test', async () => {
    const chemistry = {
      uuid: labGroupUuids.serumChemistry,
      display: 'Serum chemistry',
      setMembers: [{ uuid: 'panel', setMembers: [{ uuid: bloodTest.concept.uuid }] }],
    };
    vi.mocked(openmrsFetch).mockImplementation((url) =>
      url.includes(chemistry.uuid)
        ? Promise.resolve({ data: chemistry } as unknown as FetchResponse)
        : Promise.reject({ response: { status: 404 } }),
    );
    renderTable([bloodTest, ...manyTests.slice(0, 2)]);

    await user.selectOptions(await screen.findByRole('combobox', { name: 'Test group' }), 'Serum chemistry');

    expect(getNames()).toEqual(['Serum chloride']);
  });

  it('tells apart a patient without orders and filters without matches', async () => {
    renderTable([bloodTest]);

    await user.type(screen.getByRole('searchbox'), 'marco polo');

    expect(screen.getByText('No order matches the filters.')).toBeInTheDocument();
    expect(screen.queryByText(/there are no orders/i)).not.toBeInTheDocument();
    expect(getPrintButton()).toBeDisabled();
  });
});

describe('the state of an order', () => {
  it.each<[string, Partial<Order>]>([
    ['Received', { fulfillerStatus: 'RECEIVED' }],
    ['In progress', { fulfillerStatus: 'IN_PROGRESS' }],
    ['Completed', { fulfillerStatus: 'COMPLETED' }],
    ['Cancelled', { fulfillerStatus: 'DECLINED' }],
    ['Discontinued', { dateStopped: '2022-11-21T08:00:00.000+0000' }],
    ['Expired', { autoExpireDate: '2022-11-21T08:00:00.000+0000' }],
  ])('is "%s", and offers no changes', (state, changes) => {
    renderTable([{ ...bloodTest, ...changes }]);

    expect(within(getRow('ORD-197')).getByText(state)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^More options/ })).not.toBeInTheDocument();
  });

  it('offers changes only to the last version of an order', () => {
    const replaced = { ...bloodTest, dateStopped: bloodTest.dateActivated, fulfillerStatus: 'DECLINED' } as Order;
    const revision = {
      ...bloodTest,
      uuid: 'revision',
      action: 'REVISE',
      orderNumber: 'ORD-198',
      previousOrder: { uuid: bloodTest.uuid },
    } as Order;
    renderTable([revision, replaced]);

    expect(within(getRow('ORD-197')).getByText('Replaced')).toBeInTheDocument();
    expect(within(getRow('ORD-198')).getByRole('button', { name: /^More options/ })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^More options/ })).toHaveLength(1);
  });
});

describe('changes to an order', () => {
  it.each<{ options: Array<string>; order: Order; privileges: Array<string>; reason: string }>([
    {
      options: ['Modify order', 'Discontinue'],
      order: medication,
      privileges: [orderBasketWindow, ordersEdit, medicationsEdit],
      reason: 'a medication',
    },
    {
      options: [],
      order: medication,
      privileges: [orderBasketWindow, ordersEdit],
      reason: 'a medication without the privilege to prescribe',
    },
    {
      options: [],
      order: medication,
      privileges: [ordersEdit, medicationsEdit],
      reason: 'a medication without the order basket',
    },
    {
      options: [],
      order: medication,
      privileges: [orderBasketWindow, medicationsEdit],
      reason: 'a medication without the privilege to edit orders',
    },
    {
      options: ['Modify order', 'Cancel order'],
      order: bloodTest,
      privileges: [orderBasketWindow, ordersEdit],
      reason: 'a laboratory test',
    },
    {
      options: [],
      order: bloodTest,
      privileges: [medicationsEdit],
      reason: 'a laboratory test without its privileges',
    },
    {
      options: ['Modify order', 'Cancel order'],
      order: xRay,
      privileges: [orderBasketWindow, ordersEdit],
      reason: 'an imaging exam',
    },
    { options: [], order: xRay, privileges: [medicationsEdit], reason: 'an imaging exam without its privileges' },
  ])('offers $options for $reason', async ({ options, order, privileges }) => {
    signInWith(privileges);
    renderTable([order]);

    for (const menu of screen.queryAllByRole('button', { name: /^More options/ })) await user.click(menu);

    expect(screen.queryAllByRole('menuitem', { hidden: true }).map(({ textContent }) => textContent)).toEqual(options);
  });

  it.each([
    // The medications module does not use its order type as the others do.
    { group: 'medications', order: medication },
    { group: bloodTest.orderType.uuid, order: bloodTest },
    { group: xRay.orderType.uuid, order: xRay },
  ])(
    'leaves the new version of $order.orderNumber in the basket, where its module signs it',
    async ({ group, order }) => {
      renderTable([order]);

      await choose('Modify order');

      await waitFor(() => expect(launchOrderBasket).toHaveBeenCalledExactlyOnceWith());
      expect(getBasket()).toEqual({
        [group]: [expect.objectContaining({ action: 'REVISE', previousOrder: order.uuid })],
      });
    },
  );

  it('leaves the end of a medication in the basket, to be signed', async () => {
    renderTable([medication]);

    await choose('Discontinue');

    await waitFor(() => expect(launchOrderBasket).toHaveBeenCalledExactlyOnceWith());
    expect(getBasket()).toEqual({
      medications: [expect.objectContaining({ action: 'DISCONTINUE', previousOrder: medication.uuid })],
    });
  });

  it('keeps what the basket already had', async () => {
    putInBasket('medications', { action: 'NEW', uuid: 'another-medication' });
    renderTable([medication]);

    await choose('Modify order');

    await waitFor(() => expect(getBasket().medications).toHaveLength(2));
  });

  it('asks why an exam is cancelled', async () => {
    renderTable([bloodTest]);

    await choose('Cancel order');

    expect(launchCancellation).toHaveBeenCalledExactlyOnceWith({ order: bloodTest });
    expect(getBasket()).toEqual({});
  });

  it.each<{ inBasket: object; reason: string }>([
    { inBasket: { action: 'REVISE', previousOrder: bloodTest.uuid }, reason: 'its new version' },
    { inBasket: { action: 'NEW', testType: { conceptUuid: bloodTest.concept.uuid } }, reason: 'the same test' },
    { inBasket: { action: 'NEW', concept: { uuid: bloodTest.concept.uuid } }, reason: 'the same concept' },
  ])('does not modify a test with $reason in the basket, but can cancel it', async ({ inBasket }) => {
    putInBasket(bloodTest.orderType.uuid, inBasket);
    renderTable([bloodTest]);

    await openMenu();

    expect(getOption('Modify order')).toBeDisabled();
    expect(getOption('Cancel order')).toBeEnabled();
  });

  it('does not change again a medication that is being discontinued', async () => {
    putInBasket('medications', { action: 'DISCONTINUE', previousOrder: medication.uuid });
    renderTable([medication]);

    await openMenu();

    expect(getOption('Modify order')).toBeDisabled();
    expect(getOption('Discontinue')).toBeDisabled();
  });

  it('modifies a medication that is also being prescribed with another dose', async () => {
    putInBasket('medications', { action: 'NEW', concept: medication.concept });
    renderTable([medication]);

    await openMenu();

    expect(getOption('Modify order')).toBeEnabled();
  });

  it('changes nothing once the chart shows another patient', async () => {
    renderTable([bloodTest]);
    await openMenu();
    getPatientChartStore().setState({ patientUuid: 'another-patient' });

    await user.click(getOption('Modify order'));

    expect(orderBasketStore.getState().items).toEqual({});
    expect(launchOrderBasket).not.toHaveBeenCalled();
  });
});

describe('reading the medication to change', () => {
  it.each([
    { reason: 'cannot be read', respond: () => Promise.reject(new Error('private detail')) },
    { reason: 'is another one', respond: () => Promise.resolve({ data: { ...medication, uuid: 'another-order' } }) },
    {
      reason: 'belongs to another patient',
      respond: () => Promise.resolve({ data: { ...medication, patient: { uuid: 'another-patient' } } }),
    },
  ])('changes nothing, and says so, when it $reason', async ({ respond }) => {
    mockGetDrugOrderByUuid.mockImplementation(respond);
    renderTable([medication]);

    await choose('Modify order');

    await waitFor(() =>
      expect(showSnackbar).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          kind: 'error',
          subtitle: 'The medication order could not be loaded. Please try again.',
          title: 'Error loading medication order',
        }),
      ),
    );
    expect(getBasket()).toEqual({});
    expect(launchOrderBasket).not.toHaveBeenCalled();
  });

  it('reads it once although it is chosen twice', async () => {
    const reading = createDeferred<{ data: Order }>();
    mockGetDrugOrderByUuid.mockReturnValue(reading.promise);
    renderTable([medication]);
    await openMenu();
    const modify = getOption('Modify order');

    act(() => {
      modify.click();
      modify.click();
    });
    await act(async () => reading.resolve({ data: medication }));

    expect(mockGetDrugOrderByUuid).toHaveBeenCalledExactlyOnceWith(medication.uuid);
    expect(getBasket().medications).toHaveLength(1);
  });

  it('changes only the last one that was chosen, although the first one arrives later', async () => {
    const second = { ...medication, uuid: 'second', display: '(NEW) Ibuprofen', orderNumber: 'ORD-322' } as Order;
    const readings = {
      [medication.uuid]: createDeferred<{ data: Order }>(),
      [second.uuid]: createDeferred<{ data: Order }>(),
    };
    mockGetDrugOrderByUuid.mockImplementation((uuid: string) => readings[uuid].promise);
    renderTable([medication, second]);

    for (const { orderNumber } of [medication, second]) {
      await user.click(within(getRow(orderNumber)).getByRole('button', { name: /^More options/ }));
      await user.click(getOption('Modify order'));
    }
    await act(async () => readings[second.uuid].resolve({ data: second }));
    await act(async () => readings[medication.uuid].resolve({ data: medication }));

    expect(getBasket()).toEqual({ medications: [expect.objectContaining({ previousOrder: second.uuid })] });
    expect(showSnackbar).not.toHaveBeenCalled();
  });

  describe.each<{ change: (view: ReturnType<typeof renderTable>) => void; reason: string }>([
    {
      change: ({ rerender }) => rerender(<OrderDetailsTable patientUuid="another-patient" title="Orders" />),
      reason: 'the list shows another patient',
    },
    {
      change: () => getPatientChartStore().setState({ patientUuid: 'another-patient' }),
      reason: 'the chart opens another patient',
    },
    {
      change: ({ rerender }) => {
        signInWith([orderBasketWindow, ordersEdit, medicationsEdit], { sessionId: 'another-session' });
        rerender(table);
      },
      reason: 'somebody else signs in',
    },
    {
      change: ({ rerender }) => {
        signInWith([orderBasketWindow, ordersEdit]);
        rerender(table);
      },
      reason: 'the privilege is withdrawn',
    },
    { change: ({ unmount }) => unmount(), reason: 'the list is closed' },
  ])('when $reason meanwhile', ({ change }) => {
    it.each<{ finish: (reading: ReturnType<typeof createDeferred<{ data: Order }>>) => void; result: string }>([
      { finish: ({ resolve }) => resolve({ data: medication }), result: 'arrives' },
      { finish: ({ reject }) => reject(new Error('Too late')), result: 'fails' },
    ])('does nothing if it $result', async ({ finish }) => {
      const reading = createDeferred<{ data: Order }>();
      mockGetDrugOrderByUuid.mockReturnValue(reading.promise);
      const view = renderTable([medication]);
      await choose('Modify order');
      expect(mockGetDrugOrderByUuid).toHaveBeenCalledOnce();

      act(() => change(view));
      await act(async () => finish(reading));

      expect(orderBasketStore.getState().items).toEqual({});
      expect(launchOrderBasket).not.toHaveBeenCalled();
      expect(showSnackbar).not.toHaveBeenCalled();
    });
  });
});

describe('printing', () => {
  it('prints every order that matches, not only the ones in sight', async () => {
    let sheet: HTMLElement;
    vi.mocked(useReactToPrint).mockImplementation(({ contentRef, onAfterPrint, onBeforePrint }) => async () => {
      await onBeforePrint();
      sheet = (contentRef.current as HTMLElement).cloneNode(true) as HTMLElement;
      onAfterPrint();
    });
    renderTable([{ ...xRay, orderReasonNonCoded: 'Pneumonia' }, ...manyTests]);
    await user.selectOptions(getFilter('Order type'), 'Laboratory orders');

    await user.click(getPrintButton());
    await waitFor(() => expect(sheet).toBeDefined());

    expect(
      Array.from(sheet.querySelectorAll('tbody tr'), (row) => row.querySelector('td').firstChild.textContent),
    ).toEqual(manyTests.map(({ display }) => display).reverse());
    expect(sheet).toHaveTextContent('Ana Quispe');
    expect(sheet).toHaveTextContent('100014M');
    expect(sheet).toHaveTextContent('12 of 13 orders');
    await waitFor(() => expect(screen.queryByText('Orders in this list')).not.toBeInTheDocument());
  });

  it('says that the list could not be printed', async () => {
    vi.mocked(useReactToPrint).mockImplementation(({ onPrintError }) => () => {
      onPrintError('print', new Error('private detail'));
    });
    renderTable([bloodTest]);

    await user.click(getPrintButton());

    expect(showSnackbar).toHaveBeenCalledExactlyOnceWith({
      kind: 'error',
      title: 'The orders could not be printed. Try again.',
    });
  });
});

function createDeferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });

  return { promise, reject, resolve };
}
