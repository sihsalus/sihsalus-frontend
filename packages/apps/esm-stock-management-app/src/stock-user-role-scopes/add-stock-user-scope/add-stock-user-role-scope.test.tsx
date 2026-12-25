import { type FetchResponse, openmrsFetch, type Session, showSnackbar, useSession } from '@openmrs/esm-framework';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { type ComponentProps } from 'react';
import { renderWithSwr } from 'test-utils';
import { receiptOperationTypeMock, requisitionOperationTypeMock } from '../../../test-utils/mocks/operation-type.mock';
import { type UserRoleScope } from '../../core/api/types/identity/UserRoleScope';
import { useStockTagLocations } from '../../stock-lookups/stock-lookups.resource';
import UserRoleScopeForm from './add-stock-user-role-scope.workspace';

vi.mock('../../stock-lookups/stock-lookups.resource', async () => ({
  ...(await vi.importActual('../../stock-lookups/stock-lookups.resource')),
  useStockTagLocations: vi.fn(),
}));

const mockOpenmrsFetch = vi.mocked(openmrsFetch);

const people = [
  { uuid: 'luis', display: 'lsoto', person: { display: 'Luis Soto' } },
  { uuid: 'marco', display: 'mdiaz', person: { display: 'Marco Díaz' } },
  { uuid: 'elena', display: 'eramos', person: { display: 'Elena Ramos' } },
];
const clerkRole = {
  name: 'Inventory Clerk',
  allInheritedRoles: [{ privileges: [{ name: 'App: stockmanagement.stockoperations' }] }],
  privileges: [],
};
const nurseRole = { name: 'Enfermera', privileges: [{ name: 'Get Patients' }] };
const roles: Record<string, Array<object>> = {
  elena: [clerkRole],
  luis: [nurseRole, clerkRole],
  marco: [nurseRole],
};

const temporaryScope = {
  uuid: 'temporary-scope',
  activeFrom: '2026-12-01T00:00:00.000+0000',
  activeTo: '2099-12-31T00:00:00.000+0000',
  enabled: true,
  locations: [{ enableDescendants: true, locationName: 'Main Pharmacy', locationUuid: 'pharmacy' }],
  operationTypes: [{ operationTypeName: 'Receipt', operationTypeUuid: receiptOperationTypeMock.uuid }],
  permanent: false,
  role: 'Inventory Clerk',
  userFamilyName: 'Soto',
  userGivenName: 'Luis',
  userUuid: 'luis',
} as UserRoleScope;

type FormProps = ComponentProps<typeof UserRoleScopeForm>;

const renderForm = (extraProps: Partial<FormProps> = {}) => {
  const props: FormProps = {
    closeWorkspace: vi.fn(),
    closeWorkspaceWithSavedChanges: vi.fn(),
    promptBeforeClosing: vi.fn(),
    setTitle: vi.fn(),
    ...extraProps,
  };
  return { ...renderWithSwr(<UserRoleScopeForm {...props} />), props };
};

const choosePerson = async (user: UserEvent, name: string) => {
  await user.click(await screen.findByRole('combobox', { name: 'User' }));
  await user.click(await screen.findByText(name));
};

const optionsOf = (group: string) =>
  within(screen.getByRole('group', { name: group }))
    .getAllByRole('checkbox')
    .map((box) => (box as HTMLInputElement).labels[0].textContent);

const getSent = () =>
  mockOpenmrsFetch.mock.calls
    .filter(([, init]) => init?.method === 'POST')
    .map(([url, init]) => ({ body: init.body, path: String(url).split('/stockmanagement/')[1] }));

describe('UserRoleScopeForm', () => {
  beforeEach(() => {
    vi.mocked(useSession).mockReturnValue({
      authenticated: true,
      sessionId: 'session',
      user: { uuid: 'elena' },
    } as unknown as Session);
    vi.mocked(useStockTagLocations).mockReturnValue({
      error: undefined,
      isLoading: false,
      stockLocations: [
        { id: 'store', name: 'Main Store', resourceType: 'Location' },
        { id: 'pharmacy', name: 'Main Pharmacy', resourceType: 'Location' },
      ],
    });
    mockOpenmrsFetch.mockImplementation(async (url: string) => {
      const [path] = url.replace('/ws/rest/v1/', '').split('?');
      const [resource, uuid] = path.split('/');
      if (resource !== 'user') {
        return {
          data: { results: [receiptOperationTypeMock, requisitionOperationTypeMock] },
        } as unknown as FetchResponse;
      }
      return { data: uuid ? { uuid, roles: roles[uuid] } : { results: people } } as FetchResponse;
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('gives a person their place and their operations for good', async () => {
    const user = userEvent.setup();
    const { props } = renderForm();

    await choosePerson(user, 'Luis Soto');
    // The only role of this person that has to do with the stock, which it takes from another one.
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Role' })).toHaveValue('Inventory Clerk'));
    expect(screen.queryByRole('option', { name: 'Enfermera' })).not.toBeInTheDocument();

    expect(optionsOf('Operations')).toEqual(['All the operations', 'Receipt', 'Requisition']);
    await user.click(screen.getByRole('checkbox', { name: 'Requisition' }));
    expect(screen.queryByRole('checkbox', { name: /Also the places inside/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'Main Pharmacy' }));
    await user.click(screen.getByRole('checkbox', { name: 'Also the places inside Main Pharmacy' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(props.closeWorkspaceWithSavedChanges).toHaveBeenCalled());
    expect(getSent()).toEqual([
      {
        body: {
          activeFrom: null,
          activeTo: null,
          enabled: true,
          locations: [{ enableDescendants: true, locationUuid: 'pharmacy' }],
          operationTypes: [{ operationTypeUuid: requisitionOperationTypeMock.uuid }],
          permanent: true,
          role: 'Inventory Clerk',
          userUuid: 'luis',
        },
        path: 'userrolescope',
      },
    ]);
    expect(showSnackbar).toHaveBeenCalledWith({ kind: 'success', subtitle: 'Luis Soto', title: 'Scope saved' });
  });

  it('asks for what is missing next to each field', async () => {
    const user = userEvent.setup();
    renderForm();

    await user.click(await screen.findByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Choose at least one operation')).toBeInTheDocument();
    expect(screen.getByText('Choose at least one place')).toBeInTheDocument();
    expect(screen.getAllByText('Required')).toHaveLength(2);
    expect(getSent()).toEqual([]);
  });

  it('explains that the person needs an inventory role first', async () => {
    const user = userEvent.setup();
    renderForm();

    await choosePerson(user, 'Marco Díaz');

    expect(
      await screen.findByText('This person has no inventory role yet. Ask for one to be given to them first.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Enfermera' })).not.toBeInTheDocument();
  });

  it('does not let people give a scope to themselves, which the server refuses', async () => {
    const user = userEvent.setup();
    renderForm();

    await choosePerson(user, 'Elena Ramos');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Only somebody else can change your own scope.')).toBeInTheDocument();
    expect(getSent()).toEqual([]);
  });

  it('chooses every operation at once', async () => {
    const user = userEvent.setup();
    renderForm();

    const all = await screen.findByRole('checkbox', { name: 'All the operations' });
    await user.click(screen.getByRole('checkbox', { name: 'Receipt' }));
    expect(all).toBePartiallyChecked();
    await user.click(all);
    expect(screen.getByRole('checkbox', { name: 'Requisition' })).toBeChecked();
    expect(all).toBeChecked();
    await user.click(all);
    expect(screen.getByRole('checkbox', { name: 'Receipt' })).not.toBeChecked();
  });

  it('keeps the days of a temporary scope as they are in the calendar, also in Peru', async () => {
    vi.stubEnv('TZ', 'America/Lima');
    const user = userEvent.setup();
    const { props } = renderForm({ model: temporaryScope });

    const lastDay = await screen.findByRole('textbox', { name: 'Until' });
    expect(screen.getByRole('textbox', { name: 'From' })).toHaveValue('01/12/2026');
    expect(lastDay).toHaveValue('31/12/2099');
    expect(screen.getByRole('textbox', { name: 'User' })).toHaveAttribute('readonly');
    expect(screen.getByRole('checkbox', { name: 'Also the places inside Main Pharmacy' })).toBeChecked();

    fireEvent.change(lastDay, { target: { value: '2026-11-30' } });
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('It cannot end before it starts')).toBeInTheDocument();

    fireEvent.change(lastDay, { target: { value: '2099-06-30' } });
    await user.click(screen.getByRole('checkbox', { name: 'Enabled' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(props.closeWorkspaceWithSavedChanges).toHaveBeenCalled());
    expect(getSent()).toEqual([
      {
        // The server does not let a scope change hands, and refuses the person when it is sent again.
        body: {
          activeFrom: '2026-12-01',
          activeTo: '2099-06-30',
          enabled: false,
          locations: [{ enableDescendants: true, locationUuid: 'pharmacy' }],
          operationTypes: [{ operationTypeUuid: receiptOperationTypeMock.uuid }],
          permanent: false,
          role: 'Inventory Clerk',
        },
        path: 'userrolescope/temporary-scope',
      },
    ]);
  });

  it('says that a scope has no effect when the person no longer has its role', async () => {
    renderForm({ model: { ...temporaryScope, role: 'Inventory Manager' } });

    expect(
      await screen.findByText('This person no longer has the role Inventory Manager, so the scope has no effect.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Role' })).toHaveValue('Inventory Manager');
  });

  it('keeps what was chosen when the server refuses it', async () => {
    const user = userEvent.setup();
    const { props } = renderForm({ model: temporaryScope });
    await screen.findByRole('option', { name: 'Inventory Clerk' });
    mockOpenmrsFetch.mockRejectedValue(new Error('Synthetic failure'));

    await user.click(screen.getByRole('radio', { name: 'Permanent' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('The scope could not be saved')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Permanent' })).toBeChecked();
    expect(props.closeWorkspaceWithSavedChanges).not.toHaveBeenCalled();
  });
});
