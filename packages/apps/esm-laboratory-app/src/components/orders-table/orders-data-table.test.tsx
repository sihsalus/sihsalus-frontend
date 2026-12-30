import {
  getDefaultsFromConfigSchema,
  type Order,
  type Patient,
  showModal,
  useAppContext,
  useConfig,
  userHasAccess,
} from '@openmrs/esm-framework';
import {
  fetchVisitInsurance,
  SELF_FINANCED_CONCEPT_UUID,
  SIS_ACCREDITATION_ACTIVE_CONCEPT_UUID,
  SIS_CONCEPT_UUID,
} from '@openmrs/esm-patient-common-lib';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithSwr } from 'test-utils';
import { type Config, configSchema } from '../../config-schema';
import { useLabOrders } from '../../laboratory.resource';
import { resultOrder } from '../../laboratory-results.test-fixtures';
import OrdersDataTable from './orders-data-table.component';

vi.mock('../../laboratory.resource', () => ({
  useLabOrders: vi.fn(),
}));

vi.mock('@openmrs/esm-patient-common-lib', async (importOriginal) => ({
  ...(await importOriginal()),
  fetchVisitInsurance: vi.fn(),
}));

const mockUseConfig = vi.mocked(useConfig<Config>);
const mockUseLabOrders = vi.mocked(useLabOrders);
const mockFetchVisitInsurance = vi.mocked(fetchVisitInsurance);

function mockUseLabOrdersImplementation(props: Parameters<typeof useLabOrders>[0]) {
  const mockPatient1: Partial<Patient> = {
    uuid: 'patient-uuid-1',
    display: 'PAT-001 - Pete Seeger',
    identifiers: props.includePatientId
      ? [
          {
            uuid: 'identifier-uuid-1',
            identifier: 'PAT-001',
            preferred: true,
            voided: false,
            identifierType: {
              uuid: 'identifier-type-uuid-1',
            },
          },
          {
            uuid: 'identifier-uuid-2',
            identifier: 'BAD-ID-NOT-PREFERRED',
            preferred: false,
            voided: false,
            identifierType: {
              uuid: 'identifier-type-uuid-1',
            },
          },
        ]
      : undefined,
    person: {
      uuid: 'person-uuid-1',
      display: 'Pete Seeger',
      age: 70,
      gender: 'M',
    },
  };
  const mockPatient2: Partial<Patient> = {
    uuid: 'patient-uuid-2',
    display: 'PAT-002 - Bob Dylan',
    identifiers: props.includePatientId
      ? [
          {
            uuid: 'identifier-uuid-3',
            identifier: 'BAD-ID-WRONG-TYPE',
            preferred: true,
            voided: false,
            identifierType: {
              uuid: '05a29f94-c0ed-11e2-94be-8c13b969e334',
            },
          },
          {
            uuid: 'identifier-uuid-4',
            identifier: 'PAT-002',
            preferred: true,
            voided: false,
            identifierType: {
              uuid: 'identifier-type-uuid-1',
            },
          },
        ]
      : undefined,
    person: {
      uuid: 'person-uuid-2',
      display: 'Bob Dylan',
      age: 60,
      gender: 'M',
    },
  };

  const mockOrderer = {
    uuid: 'orderer-uuid-1',
    display: 'Dr. John Doe',
    person: {
      display: 'Dr. John Doe',
    },
  };

  const labOrders = [
    {
      uuid: 'order-uuid-1',
      orderNumber: 'ORD-001',
      patient: mockPatient1 as Patient,
      dateActivated: '2021-01-01',
      fulfillerStatus: 'RECEIVED',
      urgency: 'ROUTINE',
      orderer: mockOrderer,
      instructions: 'Inspect banjo & check tuning',
      fulfillerComment: null,
      display: 'Banjo Inspection',
      encounter: { visit: { uuid: 'visit-uuid-1' } },
    },
    {
      uuid: 'order-uuid-2',
      orderNumber: 'ORD-002',
      patient: mockPatient1 as Patient,
      dateActivated: '2021-01-01',
      fulfillerStatus: 'RECEIVED',
      urgency: 'ROUTINE',
      orderer: mockOrderer,
      instructions: 'Give it a strum',
      fulfillerComment: null,
      display: 'Guitar Inspection',
      encounter: { visit: { uuid: 'visit-uuid-1' } },
    },
    {
      uuid: 'order-uuid-3',
      orderNumber: 'ORD-003',
      patient: mockPatient2 as Patient,
      dateActivated: '2021-01-01',
      fulfillerStatus: 'RECEIVED',
      urgency: 'EMERGENCY',
      orderer: mockOrderer,
      instructions: 'Make some noise',
      fulfillerComment: null,
      display: 'Sound Check',
      encounter: { visit: { uuid: 'visit-uuid-2' } },
    },
  ]
    .filter((order) => !props.status || order.fulfillerStatus === props.status)
    .filter((order) => !props.excludeCanceled || order.fulfillerStatus !== 'CANCELLED') as unknown as Array<Order>;
  return {
    labOrders,
    previousOrdersCount: 0,
    isLoading: false,
    isError: false,
    mutate: vi.fn(),
    isValidating: false,
  };
}

describe('OrdersDataTable', () => {
  beforeEach(() => {
    vi.mocked(useAppContext).mockReset();
    mockUseLabOrders.mockImplementation(mockUseLabOrdersImplementation);
    mockFetchVisitInsurance.mockImplementation(async (visitUuid) =>
      visitUuid === 'visit-uuid-1'
        ? {
            financiadorUuid: SIS_CONCEPT_UUID,
            insuranceNumber: 'SIS-001',
            accreditationStatusUuid: SIS_ACCREDITATION_ACTIVE_CONCEPT_UUID,
            accreditationCheckedAt: '2026-08-24',
          }
        : {
            financiadorUuid: null,
            insuranceNumber: null,
            accreditationStatusUuid: null,
            accreditationCheckedAt: null,
          },
    );
  });

  it.each([
    ['Edit results', 'edit-lab-results-modal'],
    ['Print test results', 'print-lab-results-modal'],
  ])('opens %s for completed orders of the selected patient only', async (label, modalName) => {
    const layout = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 120, 40));
    mockUseConfig.mockReturnValue(getDefaultsFromConfigSchema(configSchema));
    vi.mocked(userHasAccess).mockReturnValue(true);
    const completed = {
      ...resultOrder,
      dateActivated: '2026-09-21',
      patient: { ...resultOrder.patient, person: { display: 'Paciente sintético', gender: 'M', age: 20 } },
    } as Order;
    mockUseLabOrders.mockReturnValue({
      labOrders: [completed, { ...completed, uuid: 'pending', fulfillerStatus: 'IN_PROGRESS' }],
      previousOrdersCount: 0,
      isLoading: false,
      isError: null,
      isValidating: false,
      mutate: vi.fn(),
    });
    const dispose = vi.fn();
    vi.mocked(showModal).mockReturnValue(dispose);
    renderWithSwr(<OrdersDataTable />);
    await userEvent.click(screen.getByRole('button', { name: 'Actions' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: label }));
    expect(showModal).toHaveBeenCalledWith(modalName, {
      ...(modalName === 'print-lab-results-modal' ? { size: 'lg' } : {}),
      orders: [expect.objectContaining(completed)],
      closeModal: expect.any(Function),
    });
    (vi.mocked(showModal).mock.lastCall[1] as { closeModal: () => void }).closeModal();
    expect(dispose).toHaveBeenCalledOnce();
    layout.mockRestore();
  });

  it('shows since when a patient waits and lets the user leave out the previous days', async () => {
    mockUseConfig.mockReturnValue(getDefaultsFromConfigSchema(configSchema));
    const setIncludePrevious = vi.fn();
    vi.mocked(useAppContext).mockReturnValue({
      dateRange: [new Date(2026, 11, 23), new Date(2026, 11, 23)],
      setDateRange: vi.fn(),
      includePrevious: true,
      setIncludePrevious,
    });
    const result = mockUseLabOrdersImplementation({});
    const [first, second, third] = result.labOrders;
    mockUseLabOrders.mockReturnValue({
      ...result,
      labOrders: [
        { ...first, pendingSince: new Date(2026, 11, 22, 17) },
        { ...second, pendingSince: new Date(2026, 11, 21, 8) },
        third,
      ],
      previousOrdersCount: 2,
    });

    renderWithSwr(<OrdersDataTable newOrdersOnly />);

    expect(screen.getByRole('row', { name: /Pete Seeger/ })).toHaveTextContent('2Since 21 Dec');
    expect(screen.getByRole('row', { name: /Bob Dylan/ })).not.toHaveTextContent('Since');
    await userEvent.click(screen.getByRole('checkbox', { name: 'Include 2 pending from the previous 30 days' }));
    expect(setIncludePrevious).toHaveBeenCalledWith(false);
  });

  it('keeps the filters in place while the orders of other dates load', () => {
    mockUseConfig.mockReturnValue(getDefaultsFromConfigSchema(configSchema));
    mockUseLabOrders.mockReturnValue({ ...mockUseLabOrdersImplementation({}), labOrders: [], isLoading: true });

    renderWithSwr(<OrdersDataTable />);

    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    expect(screen.getByRole('searchbox', { name: 'Search this list' })).toBeInTheDocument();
    expect(screen.getByLabelText('Order date')).toBeInTheDocument();
    expect(screen.queryByText('No lab requests found')).not.toBeInTheDocument();
  });

  it('does not show an empty list when the orders could not be loaded', () => {
    mockUseConfig.mockReturnValue(getDefaultsFromConfigSchema(configSchema));
    mockUseLabOrders.mockReturnValue({
      labOrders: [],
      previousOrdersCount: 0,
      isLoading: false,
      isError: new Error('Synthetic failure'),
      isValidating: false,
      mutate: vi.fn(),
    });

    renderWithSwr(<OrdersDataTable />);

    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByText(/there was a problem displaying this information/i)).toBeInTheDocument();
  });

  it('should render one row per patient and show lab details', async () => {
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
    });

    render(<OrdersDataTable />);
    const table = screen.getByRole('table');
    expect(table).toBeInTheDocument();
    const rows = screen.getAllByRole('row');
    expect(rows).toHaveLength(5);
    const dataRows = rows.slice(1).filter((row) => within(row).queryByLabelText('Expand current row'));
    expect(dataRows).toHaveLength(2);
    const headerRow = rows[0];
    expect(headerRow).toHaveTextContent('Patient');
    expect(headerRow).toHaveTextContent('Age');
    expect(headerRow).toHaveTextContent('Sex');
    expect(headerRow).toHaveTextContent('SIS coverage');
    expect(headerRow).toHaveTextContent('Total Orders');
    const row1 = dataRows[0];
    expect(row1).toHaveTextContent('Pete Seeger');
    expect(row1).toHaveTextContent('70');
    expect(row1).toHaveTextContent('M');
    expect(row1).toHaveTextContent('2');
    const row2 = dataRows[1];
    expect(row2).toHaveTextContent('Bob Dylan');
    expect(row2).toHaveTextContent('60');
    expect(row2).toHaveTextContent('M');
    expect(row2).toHaveTextContent('1');
    expect(await within(row1).findByText('Active SIS')).toBeInTheDocument();
    expect(await within(row2).findByText('Verify SIS')).toBeInTheDocument();
    expect(within(row2).queryByText('No SIS')).not.toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(within(row1).getByLabelText('Expand current row'));

    const orderDetailsTables = within(table).getAllByRole('table');
    expect(orderDetailsTables).toHaveLength(2);
    const orderDetailsTable1 = orderDetailsTables[0];
    const orderDetailsTable2 = orderDetailsTables[1];
    expect(orderDetailsTable1).toHaveTextContent('Banjo Inspection');
    expect(orderDetailsTable1).toHaveTextContent('Inspect banjo & check tuning');
    expect(orderDetailsTable1).toHaveTextContent('Dr. John Doe');
    expect(orderDetailsTable1).toHaveTextContent('01-Jan-2021');
    expect(orderDetailsTable1).toHaveTextContent('Received');
    expect(orderDetailsTable1).toHaveTextContent('Rutina');
    expect(orderDetailsTable2).toHaveTextContent('Guitar Inspection');
    expect(orderDetailsTable2).toHaveTextContent('Give it a strum');
    expect(orderDetailsTable2).toHaveTextContent('Dr. John Doe');
    expect(orderDetailsTable2).toHaveTextContent('01-Jan-2021');
    expect(orderDetailsTable2).toHaveTextContent('Received');
    expect(orderDetailsTable2).toHaveTextContent('Rutina');
  });

  it('distinguishes explicit non-SIS financing from a missing payer', async () => {
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
    });
    mockFetchVisitInsurance.mockImplementation(async (visitUuid) =>
      visitUuid === 'visit-uuid-1'
        ? {
            financiadorUuid: SIS_CONCEPT_UUID,
            insuranceNumber: 'SIS-001',
            accreditationStatusUuid: SIS_ACCREDITATION_ACTIVE_CONCEPT_UUID,
            accreditationCheckedAt: '2026-08-24',
          }
        : {
            financiadorUuid: SELF_FINANCED_CONCEPT_UUID,
            insuranceNumber: null,
            accreditationStatusUuid: null,
            accreditationCheckedAt: null,
          },
    );

    renderWithSwr(<OrdersDataTable />);

    const rows = screen.getAllByRole('row');
    const dataRows = rows.slice(1).filter((row) => within(row).queryByLabelText('Expand current row'));
    const nonSisRow = dataRows[1];
    expect(await within(nonSisRow).findByText('No SIS')).toBeInTheDocument();
    expect(within(nonSisRow).queryByText('Verify SIS')).not.toBeInTheDocument();
  });

  it('should show patient identifier if it is configured', () => {
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
      labTableColumns: ['patientId', 'age', 'totalOrders'],
      patientIdIdentifierTypeUuid: 'identifier-type-uuid-1',
    });
    render(<OrdersDataTable />);
    const rows = screen.getAllByRole('row');
    expect(rows).toHaveLength(5);
    const dataRows = rows.slice(1).filter((row) => within(row).queryByLabelText('Expand current row'));
    expect(dataRows).toHaveLength(2);
    const row1 = dataRows[0];
    expect(row1).toHaveTextContent('PAT-001');
    expect(row1).toHaveTextContent('70');
    expect(row1).toHaveTextContent('2');
    const row2 = dataRows[1];
    expect(row2).toHaveTextContent('PAT-002');
    expect(row2).toHaveTextContent('60');
    expect(row2).toHaveTextContent('1');
    expect(screen.queryByText(/BAD-ID/)).not.toBeInTheDocument();
  });

  it('uses the authorized patient display when the role cannot view the nested person', async () => {
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
    });
    const result = mockUseLabOrdersImplementation({});
    mockUseLabOrders.mockReturnValue({
      ...result,
      labOrders: [
        {
          ...result.labOrders[0],
          patient: {
            uuid: 'patient-with-redacted-person',
            display: 'PAT-REDACTED - Authorized Patient Display',
          } as Patient,
        },
      ],
    });

    renderWithSwr(<OrdersDataTable />);

    expect(await screen.findByText('PAT-REDACTED - Authorized Patient Display')).toBeInTheDocument();
  });
});
