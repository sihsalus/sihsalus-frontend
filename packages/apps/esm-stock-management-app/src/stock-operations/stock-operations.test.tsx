import {
  closeWorkspace,
  type FetchResponse,
  getDefaultsFromConfigSchema,
  launchWorkspace,
  OpenmrsDateRangePicker,
  openmrsFetch,
  useConfig,
} from '@openmrs/esm-framework';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithSwr } from 'test-utils';
import { type ConfigObject, configSchema } from '../config-schema';
import { type StockOperationDTO } from '../core/api/types/stockOperation/StockOperationDTO';
import StockOperations from './stock-operations.component';

const mockOpenmrsFetch = vi.mocked(openmrsFetch);

const receiptType = { uuid: 'receipt-type', name: 'Receipt', operationType: 'receipt' };
const adjustmentType = { uuid: 'adjustment-type', name: 'Adjustment', operationType: 'adjustment' };
const issueType = { uuid: 'issue-type', name: 'Stock Issue', operationType: 'stockissue' };

const mayRegister = (operationTypeUuid: string) => ({
  operationTypeUuid,
  privilege: 'Task: stockmanagement.stockoperations.mutate',
});

const receipt = {
  uuid: 'receipt',
  creatorFamilyName: 'Ramos',
  creatorGivenName: 'Elena',
  dateCreated: '2026-12-09T15:00:00.000+0000',
  destinationName: 'Main Store',
  operationDate: '2026-12-09T15:00:00.000+0000',
  operationNumber: 'MAI-RE-0001',
  operationType: 'receipt',
  operationTypeName: 'Receipt',
  operationTypeUuid: 'receipt-type',
  permission: { canEdit: true },
  responsiblePersonFamilyName: 'Quispe',
  responsiblePersonGivenName: 'Rosa',
  returnReason: 'Falta la guía de remisión',
  returnedByFamilyName: 'Soto',
  returnedByGivenName: 'Luis',
  returnedDate: '2026-12-10T15:00:00.000+0000',
  sourceName: 'DIRIS',
  status: 'RETURNED',
  stockOperationItems: [
    {
      uuid: 'syrup-line',
      batchNo: 'L-100',
      commonName: 'Jarabe para la fiebre',
      expiration: '2027-06-30T05:00:00.000+0000',
      quantity: 12,
      stockItemName: 'PARACETAMOL 120 mg/5 mL',
      stockItemPackagingUOMName: 'Caja',
    },
    { uuid: 'gloves-line', batchNo: 'G-7', quantity: 3, stockItemName: 'Guantes', stockItemPackagingUOMName: 'Caja' },
  ],
} as unknown as StockOperationDTO;

const withNames = (uuid: string, fullName: string, shortName: string) => ({
  uuid,
  display: fullName,
  names: [
    { conceptNameType: 'FULLY_SPECIFIED', locale: 'en', name: fullName },
    { conceptNameType: 'SHORT', locale: 'en', name: shortName },
  ],
});
const boxUnit = withNames('box', 'Inventory packaging unit: Box', 'Box');
const expiryReason = withNames('expiry', 'Inventory adjustment reason: Expired', 'Expired');

let operation = receipt;
let privileges = [mayRegister('receipt-type')];

const answer = (url: string): unknown => {
  if (url.includes('/stockoperationtype')) {
    return { results: [receiptType, adjustmentType, issueType] };
  }
  if (url.includes('/stockmanagement/session')) {
    return { privileges };
  }
  if (url.includes('/concept/')) {
    return { uuid: 'catalog', setMembers: [{ uuid: 'donation', display: 'Donación' }, expiryReason, boxUnit] };
  }
  if (url.includes('/stockoperation/')) {
    return operation;
  }
  return { results: [operation], totalCount: 1 };
};

const lastListQuery = () => {
  const [url] = mockOpenmrsFetch.mock.calls.filter(([path]) => path.includes('/stockoperation?')).at(-1);
  return new URL(url, globalThis.location.origin).searchParams;
};

describe('StockOperations', () => {
  beforeEach(() => {
    operation = receipt;
    privileges = [mayRegister('receipt-type')];
    vi.mocked(useConfig<ConfigObject>).mockReturnValue(getDefaultsFromConfigSchema(configSchema));
    vi.mocked(closeWorkspace).mockImplementation((_name, options) => {
      options?.onWorkspaceClose?.();
      return true;
    });
    mockOpenmrsFetch.mockImplementation(async (url: string) => ({ data: answer(url) }) as FetchResponse);
  });

  afterEach(() => {
    globalThis.history.replaceState({}, '', '/');
  });

  it('shows what each operation moves, between which places and in which status', async () => {
    renderWithSwr(<StockOperations />);

    const row = (await screen.findByText('MAI-RE-0001')).closest('tr');
    expect(row).toHaveTextContent('Receipt');
    expect(row).toHaveTextContent('Jarabe para la fiebre');
    expect(row).toHaveTextContent('and 1 more');
    expect(row).toHaveTextContent('DIRIS → Main Store');
    expect(row).toHaveTextContent('RETURNED');
  });

  it('opens the operation as it is now', async () => {
    const user = userEvent.setup();
    renderWithSwr(<StockOperations />);

    await user.click(await screen.findByRole('button', { name: 'MAI-RE-0001' }));

    await waitFor(() =>
      expect(launchWorkspace).toHaveBeenCalledWith(
        'stock-operation-form-workspace',
        expect.objectContaining({
          stockOperation: receipt,
          stockOperationType: receiptType,
          workspaceTitle: 'Edit Receipt',
        }),
      ),
    );
    expect(mockOpenmrsFetch).toHaveBeenCalledWith(expect.stringMatching(/\/stockoperation\/receipt\?v=full$/));
  });

  it('does not open an operation that can no longer be changed', async () => {
    operation = { ...receipt, permission: null };
    renderWithSwr(<StockOperations />);

    expect(await screen.findByText('MAI-RE-0001')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'MAI-RE-0001' })).not.toBeInTheDocument();
  });

  it('offers the types that the person may register, without reading the scopes of everybody', async () => {
    const user = userEvent.setup();
    privileges = [
      mayRegister('receipt-type'),
      mayRegister('issue-type'),
      { operationTypeUuid: 'adjustment-type', privilege: 'App: stockmanagement.stockoperations' },
    ];
    renderWithSwr(<StockOperations />);

    await user.click(await screen.findByRole('button', { name: 'New operation' }));

    // A stock issue starts from the requisition that it answers.
    const options = await screen.findAllByRole('menuitem', { hidden: true });
    expect(options.map(({ textContent }) => textContent)).toEqual(['Receipt']);
    await user.click(options[0]);
    expect(launchWorkspace).toHaveBeenCalledWith(
      'stock-operation-form-workspace',
      expect.objectContaining({ stockOperationType: receiptType, workspaceTitle: 'New: Receipt' }),
    );
    expect(mockOpenmrsFetch).not.toHaveBeenCalledWith(expect.stringContaining('/userrolescope'));
  });

  it('starts with the operations that wait for somebody when the summary asks for them', async () => {
    globalThis.history.replaceState({}, '', '/?status=pending');
    renderWithSwr(<StockOperations />);

    expect(await screen.findByText('MAI-RE-0001')).toBeInTheDocument();
    expect(lastListQuery().get('status')).toBe('NEW,SUBMITTED,DISPATCHED,RETURNED');
    expect(screen.getByRole('combobox', { name: 'Status' })).toHaveDisplayValue('Pending operations');
  });

  it('asks the server for the chosen days, whole, and for the chosen type and source', async () => {
    const user = userEvent.setup();
    renderWithSwr(<StockOperations />);
    await screen.findByText('MAI-RE-0001');

    await user.selectOptions(screen.getByRole('combobox', { name: 'Operation type' }), 'Adjustment');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Source type' }), 'Donación');
    act(() => {
      vi.mocked(OpenmrsDateRangePicker).mock.lastCall[0].onChange([new Date(2026, 11, 1), new Date(2026, 11, 10)]);
    });

    await waitFor(() => expect(lastListQuery().get('operationDateMin')).toBe(new Date(2026, 11, 1).toISOString()));
    expect(lastListQuery().get('operationDateMax')).toBe(new Date(2026, 11, 10, 23, 59, 59, 999).toISOString());
    expect(lastListQuery().get('operationTypeUuid')).toBe('adjustment-type');
    expect(lastListQuery().get('sourceTypeUuid')).toBe('donation');

    act(() => {
      vi.mocked(OpenmrsDateRangePicker).mock.lastCall[0].onChange([null, null]);
    });
    await waitFor(() => expect(lastListQuery().has('operationDateMin')).toBe(false));
  });

  it('tells whoever has no place assigned why there is nothing to see', async () => {
    privileges = [];
    renderWithSwr(<StockOperations />);

    expect(await screen.findByText('You have no stock places assigned')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'New operation' })).not.toBeInTheDocument();
  });

  it('shows the history, the items and the actions of an open row', async () => {
    const user = userEvent.setup();
    renderWithSwr(<StockOperations />);

    await user.click(await screen.findByRole('button', { name: 'Details of MAI-RE-0001' }));

    expect(screen.getByText('Quispe Rosa')).toBeInTheDocument();
    expect(screen.getByText('Ramos Elena')).toBeInTheDocument();
    expect(screen.getByText('Soto Luis')).toBeInTheDocument();
    expect(screen.getByText('Falta la guía de remisión')).toBeInTheDocument();
    const syrup = screen.getByText('PARACETAMOL 120 mg/5 mL').closest('tr');
    expect(syrup).toHaveTextContent(/Batch L-100 · Expires on .*2027/);
    expect(syrup).toHaveTextContent('12 Caja');
    expect(await screen.findByRole('button', { name: 'Cancel' })).toBeInTheDocument();
  });

  it('tells why a disposal was made and names its reason and its units as the forms do', async () => {
    const user = userEvent.setup();
    operation = {
      ...receipt,
      reasonName: 'Inventory adjustment reason: Expired',
      remarks: 'Se retiró del estante',
      stockOperationItems: [
        { ...receipt.stockOperationItems[0], stockItemPackagingUOMName: 'Inventory packaging unit: Box' },
      ],
    } as StockOperationDTO;
    renderWithSwr(<StockOperations />);

    await user.click(await screen.findByRole('button', { name: 'Details of MAI-RE-0001' }));

    expect(await screen.findByText('Se retiró del estante')).toBeInTheDocument();
    expect(screen.getByText('Expired', { selector: 'dd' })).toBeInTheDocument();
    expect(screen.getByText('12 Box')).toBeInTheDocument();
  });
});
