import {
  type FetchResponse,
  getDefaultsFromConfigSchema,
  openmrsFetch,
  useConfig,
  useOpenmrsFetchAll,
  usePatient,
  useSession,
} from '@openmrs/esm-framework';
import { FINANCIADOR_VISIT_ATTRIBUTE_TYPE_UUID, SIS_CONCEPT_UUID } from '@openmrs/esm-patient-common-lib';
import { screen, within } from '@testing-library/react';
import useSWR from 'swr';
import { vi } from 'vitest';
import { type BillingConfig, configSchema } from '../src/config-schema';
import { keepBills, type ServerBill, syntheticBills, syntheticPatients } from './bills';

type Body = Record<string, unknown>;

interface Named {
  description?: string;
  name: string;
  uuid: string;
}

interface ServerPrice {
  method?: string;
  name: string;
  price: number;
  uuid: string;
}

interface ServerService extends Named {
  exam?: string;
  prices: Array<ServerPrice>;
  shortName?: string;
  status: string;
  type?: string;
}

interface CashDesk {
  bills: Array<ServerBill>;
  cashPoints: Array<Named & { place: string }>;
  exams: Array<{ kind: string; name: string; uuid: string }>;
  /** Whether the public insurance pays for the visits. */
  isInsured: boolean;
  methods: Array<Named>;
  patients: typeof syntheticPatients;
  places: Array<{ display: string; uuid: string }>;
  services: Array<ServerService>;
  types: Array<{ display: string; uuid: string }>;
}

const syntheticCashDesk: CashDesk = {
  bills: syntheticBills,
  cashPoints: [
    { uuid: 'main', description: 'Beside the entrance', name: 'Main cash point', place: 'admission' },
    { uuid: 'night', name: 'Night cash point', place: 'emergency' },
  ],
  exams: [
    { uuid: 'count', kind: 'LabSet', name: 'Blood count' },
    { uuid: 'glucose', kind: 'Test', name: 'Blood glucose' },
  ],
  isInsured: false,
  methods: [
    { uuid: 'cash', description: 'Notes and coins', name: 'Cash' },
    { uuid: 'card', name: 'Card' },
  ],
  patients: syntheticPatients,
  places: [
    { uuid: 'emergency', display: 'Emergency' },
    { uuid: 'admission', display: 'Admission' },
  ],
  services: [
    { uuid: 'ultrasound', name: 'Ultrasound', prices: [], status: 'ENABLED' },
    {
      uuid: 'consultation',
      name: 'Consultation',
      prices: [
        { uuid: 'price-cash', method: 'cash', name: 'Cash', price: 10 },
        { uuid: 'price-card', method: 'card', name: 'Card', price: 12.5 },
      ],
      shortName: 'General',
      status: 'ENABLED',
      type: 'visit',
    },
    {
      uuid: 'blood-count',
      exam: 'count',
      name: 'Laboratory A',
      prices: [
        { uuid: 'price-count-cash', method: 'cash', name: 'Cash', price: 18 },
        { uuid: 'price-count-card', method: 'card', name: 'Card', price: 18 },
      ],
      status: 'ENABLED',
    },
    {
      uuid: 'surgery',
      name: 'Surgery',
      prices: [{ uuid: 'price-surgery', method: 'cash', name: 'Cash', price: 1234.5 }],
      status: 'DISABLED',
    },
  ],
  types: [
    { uuid: 'visit', display: 'Visits' },
    { uuid: 'test', display: 'Tests' },
  ],
};

/** Every page of a list at once, as the framework gives it. */
function useWholeAnswer(url: string) {
  const { data, error, isLoading, mutate } = useSWR<FetchResponse<{ results: Array<unknown> }>>(url, openmrsFetch);
  return { data: data?.data.results, error, hasMore: false, isLoading, mutate };
}

/** Who uses the application, which is somebody who can do everything unless the test says otherwise. */
export const signIn = ({
  isProvider = true,
  privileges = [
    'app:home.facturacion',
    'app:home.facturacion.editar',
    'app:hoja.clinica.facturacion',
    'app:hoja.clinica.facturacion.editar',
  ],
} = {}) =>
  vi.mocked(useSession).mockReturnValue({
    authenticated: true,
    currentProvider: isProvider ? { uuid: 'cashier', identifier: 'cashier' } : undefined,
    sessionId: 'synthetic-session',
    sessionLocation: { uuid: 'hospital', display: 'Synthetic hospital', links: [] },
    user: { privileges: privileges.map((display) => ({ uuid: display, display, links: [] })) },
  } as unknown as ReturnType<typeof useSession>);

/** A cash desk in memory that answers, and refuses, what the billing module of OpenMRS does. */
export function startBillingServer(changes: Partial<CashDesk> = {}, config: Partial<BillingConfig> = {}) {
  const desk = structuredClone({ ...syntheticCashDesk, ...changes });
  const sent: Array<{ body?: Body; request: string }> = [];
  /** The kinds of records that the server does not let anybody change for now. */
  const refused = new Set<string>();
  let created = 0;
  const getNewUuid = () => {
    created += 1;
    return `new-${created}`;
  };

  const ledger = keepBills(desk, getNewUuid);

  const findName = (items: Array<Named>, uuid?: string) => {
    const item = items.find((current) => current.uuid === uuid);
    // The server goes on naming what was removed.
    return uuid ? { uuid, name: item?.name ?? 'Removed' } : null;
  };

  const readServices = () =>
    desk.services.map((service) => ({
      uuid: service.uuid,
      concept: service.exam
        ? { uuid: service.exam, display: desk.exams.find(({ uuid }) => uuid === service.exam)?.name }
        : null,
      name: service.name,
      servicePrices: service.prices.map(({ method, name, price, uuid }) => ({
        uuid,
        name,
        paymentMode: findName(desk.methods, method),
        price,
      })),
      serviceStatus: service.status,
      serviceType: desk.types.find(({ uuid }) => uuid === service.type) ?? null,
      shortName: service.shortName ?? null,
    }));

  const readCashPoints = () =>
    desk.cashPoints.map(({ place, ...cashPoint }) => ({
      ...cashPoint,
      location: desk.places.find(({ uuid }) => uuid === place) ?? null,
    }));

  const saveService = (uuid: string | undefined, body: Body) => {
    const prices = body.servicePrices as Array<{ name: string; paymentMode?: string; price: number; uuid?: string }>;
    if (!prices) {
      throw new Error('[servicePrices is null]');
    }
    let service = desk.services.find((item) => item.uuid === uuid);
    if (!service) {
      service = { uuid: getNewUuid(), name: '', prices: [], status: 'ENABLED' };
      desk.services.push(service);
    }
    Object.assign(service, {
      exam: body.concept ?? undefined,
      name: body.name,
      // The prices that do not come are removed, and the ones without an identifier are new.
      prices: prices.map(({ name, paymentMode, price, uuid: priceUuid }) => ({
        uuid: priceUuid ?? getNewUuid(),
        method: paymentMode,
        name,
        price,
      })),
      shortName: body.shortName,
      status: body.serviceStatus ?? service.status,
      ...('serviceType' in body ? { type: body.serviceType } : {}),
    });
    return true;
  };

  const saveNamed = (items: Array<Named>, uuid: string | undefined, values: Body) => {
    let item = items.find((current) => current.uuid === uuid);
    if (!item) {
      item = { uuid: getNewUuid(), name: '' };
      items.push(item);
    }
    return Object.assign(item, values);
  };

  const remove = (resource: string, uuid: string | undefined, reason: string | null) => {
    if (resource === 'billing/bill') {
      return ledger.remove(uuid, reason);
    }
    if (resource === 'billing/billLineItem') {
      return ledger.removeLine(uuid, reason);
    }
    if (resource === 'billing/cashPoint' && !reason) {
      throw new Error('[The reason is required]');
    }
    const list = resource === 'billing/cashPoint' ? desk.cashPoints : desk.methods;
    list.splice(
      list.findIndex((item) => item.uuid === uuid),
      1,
    );
    return null;
  };

  const answer = (method: string, resource: string, uuid: string | undefined, body: Body, query: URLSearchParams) => {
    if (method === 'DELETE') {
      return remove(resource, uuid, query.get('reason'));
    }
    if (method === 'POST') {
      const { location: place, ...values } = body;
      return {
        'billing/api': () => saveService(undefined, body),
        'billing/bill': () => ledger.save(uuid, body),
        'billing/bill/payment': () => ledger.pay(uuid, body),
        'billing/billableService': () => saveService(uuid, body),
        'billing/cashPoint': () => saveNamed(desk.cashPoints, uuid, { ...values, place }),
        'billing/paymentMode': () => saveNamed(desk.methods, uuid, body),
      }[resource]();
    }
    if (resource === 'concept' && uuid) {
      return { setMembers: desk.types };
    }
    if (resource === 'billing/bill') {
      return structuredClone(uuid ? ledger.read(uuid) : ledger.search(query));
    }
    if (resource === 'visit') {
      const payer = {
        attributeType: { uuid: FINANCIADOR_VISIT_ATTRIBUTE_TYPE_UUID },
        value: { uuid: SIS_CONCEPT_UUID },
      };
      return { attributes: desk.isInsured ? [payer] : [] };
    }
    const search = query.get('q')?.toLowerCase() ?? '';
    return {
      results: structuredClone(
        {
          'billing/billableService': readServices,
          'billing/cashPoint': readCashPoints,
          'billing/paymentMode': () => desk.methods,
          concept: () =>
            desk.exams
              .filter(({ name }) => name.toLowerCase().includes(search))
              .map(({ kind, name, uuid: exam }) => ({ uuid: exam, conceptClass: { display: kind }, display: name })),
          location: () => desk.places,
        }[resource]() as Array<unknown>,
      ),
    };
  };

  vi.mocked(openmrsFetch).mockImplementation(async (url, { body, method = 'GET' } = {}) => {
    const { pathname, searchParams } = new URL(url.replace('/ws/rest/v1/', '/'), 'http://server');
    const path = pathname.slice(1);
    const [first, second, third, part] = path.split('/');
    const [resource, uuid] =
      first === 'billing' ? [[first, second, part].filter(Boolean).join('/'), third] : [first, second];
    const values = body as Body | undefined;
    if (method !== 'GET') {
      sent.push({ ...(values ? { body: values } : {}), request: `${method} ${path}` });
      if (refused.has(resource)) {
        throw new Error('Synthetic failure');
      }
    }
    return { data: answer(method, resource, uuid, values ?? {}, searchParams) } as FetchResponse;
  });
  vi.mocked(useOpenmrsFetchAll).mockImplementation(useWholeAnswer as unknown as typeof useOpenmrsFetchAll);
  vi.mocked(usePatient).mockImplementation(
    (uuid) =>
      ({
        error: null,
        isLoading: false,
        patient: { id: uuid, name: [{ text: desk.patients.find((patient) => patient.uuid === uuid)?.name }] },
        patientUuid: uuid,
      }) as ReturnType<typeof usePatient>,
  );
  signIn();
  vi.mocked(useConfig<BillingConfig>).mockReturnValue({
    ...getDefaultsFromConfigSchema<BillingConfig>(configSchema),
    ...config,
  });

  return { desk, refused, sent };
}

const readCells = (row: HTMLElement) =>
  [...row.children].map(({ textContent }) => textContent.replace(/\s+/g, ' ').trim());

/** The texts of a list, row by row and without its header. */
export const readRows = () => screen.getAllByRole('row').slice(1).map(readCells);

/** What the amounts of a bill are, one under the other and without their header. */
export const readAmounts = (table: string) =>
  within(screen.getByRole('table', { name: table }))
    .getAllByRole('row')
    .slice(1)
    .map((row) => readCells(row).filter(Boolean));

/** What the framework gives to every panel. */
export const getPanelProps = () => ({
  closeWorkspace: vi.fn().mockResolvedValue(true),
  groupProps: null,
  isRootWorkspace: true,
  launchChildWorkspace: vi.fn().mockResolvedValue(true),
  showActionMenu: false,
  windowName: 'billable-services-window',
  windowProps: null,
  workspaceName: 'synthetic-workspace',
});
