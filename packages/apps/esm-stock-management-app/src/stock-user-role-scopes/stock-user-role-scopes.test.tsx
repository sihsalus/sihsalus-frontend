import {
  closeWorkspace,
  type FetchResponse,
  launchWorkspace,
  openmrsFetch,
  type Session,
  useSession,
} from '@openmrs/esm-framework';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithSwr } from 'test-utils';
import { type UserRoleScope } from '../core/api/types/identity/UserRoleScope';
import StockUserRoleScopes from './stock-user-role-scopes.component';

const mockOpenmrsFetch = vi.mocked(openmrsFetch);

const clerkScope = {
  uuid: 'clerk-scope',
  enabled: true,
  locations: [
    { locationName: 'Main Store', locationUuid: 'store', enableDescendants: true },
    { locationName: 'Main Pharmacy', locationUuid: 'pharmacy', enableDescendants: false },
  ],
  operationTypes: [
    { operationTypeName: 'Receipt', operationTypeUuid: 'receipt-type' },
    { operationTypeName: 'Requisition', operationTypeUuid: 'requisition-type' },
  ],
  permanent: true,
  role: 'Inventory Clerk',
  userFamilyName: 'Quispe',
  userGivenName: 'Rosa',
  userUuid: 'clerk',
} as UserRoleScope;

const ownScope = {
  uuid: 'own-scope',
  activeFrom: '2026-12-01T00:00:00.000+0000',
  activeTo: '2026-12-31T00:00:00.000+0000',
  enabled: true,
  locations: [],
  operationTypes: [],
  permanent: false,
  role: 'Inventory Administrator',
  userFamilyName: 'Ramos',
  userGivenName: 'Elena',
  userUuid: 'administrator',
} as UserRoleScope;

describe('StockUserRoleScopes', () => {
  beforeEach(() => {
    vi.mocked(closeWorkspace).mockImplementation((_name, options) => {
      options?.onWorkspaceClose?.();
      return true;
    });
    vi.mocked(useSession).mockReturnValue({
      authenticated: true,
      sessionId: 'session',
      user: { uuid: 'administrator' },
    } as Session);
    mockOpenmrsFetch.mockResolvedValue({ data: { results: [clerkScope, ownScope], totalCount: 2 } } as FetchResponse);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('says in which places and for how long each person may do what', async () => {
    vi.stubEnv('TZ', 'America/Lima');
    renderWithSwr(<StockUserRoleScopes />);

    const clerkRow = (await screen.findByText('Quispe Rosa')).closest('tr');
    expect(clerkRow).toHaveTextContent('Inventory Clerk');
    expect(clerkRow).toHaveTextContent('Main Store and the places inside it');
    expect(screen.getByText('Main Pharmacy')).toBeInTheDocument();
    expect(clerkRow).toHaveTextContent('Receipt, Requisition');
    expect(clerkRow).toHaveTextContent('Permanent');

    const ownRow = screen.getByText('Ramos Elena').closest('tr');
    expect(ownRow).toHaveTextContent(/\b0?1\D+2026 – 31\D+2026/);
    expect(screen.queryByText('Disabled')).not.toBeInTheDocument();
  });

  it('marks the scopes that do not work', async () => {
    mockOpenmrsFetch.mockResolvedValue({
      data: { results: [{ ...clerkScope, enabled: false }], totalCount: 1 },
    } as FetchResponse);
    renderWithSwr(<StockUserRoleScopes />);

    expect(await screen.findByText('Disabled')).toBeInTheDocument();
    expect(screen.queryByText('Permanent')).not.toBeInTheDocument();
  });

  it('opens and deletes the scope of somebody else, and not the own one, which the server refuses', async () => {
    const user = userEvent.setup();
    renderWithSwr(<StockUserRoleScopes />);

    await user.click(await screen.findByRole('button', { name: 'Quispe Rosa' }));

    expect(launchWorkspace).toHaveBeenCalledWith('stock-user-role-scopes-form-workspace', {
      formKey: expect.any(Number),
      model: clerkScope,
      workspaceTitle: 'Edit user role scope',
    });
    expect(screen.getByRole('button', { name: 'Delete user role scope: Quispe Rosa' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Ramos Elena/ })).not.toBeInTheDocument();
    expect(screen.getByText('Only somebody else can change your own scope.')).toBeInTheDocument();
  });

  it('looks for the person on the server, which has every page', async () => {
    const user = userEvent.setup();
    renderWithSwr(<StockUserRoleScopes />);
    await screen.findByText('Quispe Rosa');

    await user.type(screen.getByRole('searchbox', { name: 'Search by the name of the person' }), 'q');

    await waitFor(() =>
      expect(mockOpenmrsFetch.mock.lastCall[0]).toMatch(
        /\/stockmanagement\/userrolescope\?q=q&v=default&limit=10&totalCount=true$/,
      ),
    );
  });
});
