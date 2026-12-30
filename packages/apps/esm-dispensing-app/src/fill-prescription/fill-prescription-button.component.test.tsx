import { launchWorkspace2 } from '@openmrs/esm-framework';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { dispensingEditPrivilege, PRIVILEGE_ADD_ORDERS, PRIVILEGE_CREATE_DISPENSE } from '../constants';
import routes from '../routes.json';
import FillPrescriptionButton from './fill-prescription-button.component';

const mockUseSession = vi.hoisted(() => vi.fn());
const mockUserHasAccess = vi.hoisted(() => vi.fn());

vi.mock('@openmrs/esm-framework', () => ({
  AddIcon: () => <span aria-hidden="true" />,
  launchWorkspace2: vi.fn(),
  openmrsFetch: vi.fn(),
  restBaseUrl: '/ws/rest/v1',
  showModal: vi.fn(),
  showSnackbar: vi.fn(),
  useLayoutType: () => 'desktop',
  useSession: () => mockUseSession(),
  userHasAccess: (...args: Array<unknown>) => mockUserHasAccess(...args),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (_key: string, defaultValue?: string) => defaultValue,
  }),
}));

describe('FillPrescriptionButton', () => {
  beforeEach(() => {
    mockUseSession.mockReturnValue({ user: { uuid: 'user-1' } });
    mockUserHasAccess.mockReturnValue(true);
  });

  it('shows the action when the user has both frontend and backend privileges', () => {
    render(<FillPrescriptionButton />);

    expect(mockUserHasAccess).toHaveBeenCalledWith(
      dispensingEditPrivilege,
      expect.objectContaining({ uuid: 'user-1' }),
    );
    expect(mockUserHasAccess).toHaveBeenCalledWith(
      PRIVILEGE_CREATE_DISPENSE,
      expect.objectContaining({ uuid: 'user-1' }),
    );
    expect(mockUserHasAccess).toHaveBeenCalledWith(PRIVILEGE_ADD_ORDERS, expect.objectContaining({ uuid: 'user-1' }));
    expect(screen.getByRole('button', { name: 'Register prescription manually' })).toHaveClass('cds--btn--tertiary');
  });

  it('starts the visit of a minor with companion panels that belong to its own window', async () => {
    render(<FillPrescriptionButton />);
    await userEvent.click(screen.getByRole('button', { name: 'Register prescription manually' }));

    const [searchWorkspace, , windowProps] = vi.mocked(launchWorkspace2).mock.calls[0];
    const { startVisitWorkspaceName, startVisitWorkspaceProps } = windowProps as {
      startVisitWorkspaceName: string;
      startVisitWorkspaceProps: Record<string, string>;
    };
    const registered = [searchWorkspace, startVisitWorkspaceName, ...Object.values(startVisitWorkspaceProps)].map(
      (name) => routes.workspaces2.find((workspace) => workspace.name === name),
    );

    expect(registered.map((workspace) => workspace?.window)).toEqual(Array(4).fill('fill-prescription-window'));
    expect(registered.map((workspace) => workspace?.component)).toEqual([
      '@sihsalus/esm-patient-search-app#patientSearchWorkspace2',
      '@sihsalus/esm-patient-chart-app#startVisitWorkspace',
      '@sihsalus/esm-patient-chart-app#companionPersonRegistrationWorkspace',
      '@sihsalus/esm-patient-chart-app#companionPersonSearchWorkspace',
    ]);
  });

  it('hides the action when the user lacks the frontend edit privilege', () => {
    mockUserHasAccess.mockImplementation((privilege) => privilege === PRIVILEGE_CREATE_DISPENSE);

    render(<FillPrescriptionButton />);

    expect(screen.queryByRole('button', { name: 'Register prescription manually' })).not.toBeInTheDocument();
  });

  it('hides the action when the user lacks the backend dispense privilege', () => {
    mockUserHasAccess.mockImplementation((privilege) => privilege === dispensingEditPrivilege);

    render(<FillPrescriptionButton />);

    expect(mockUserHasAccess).toHaveBeenCalledWith(
      PRIVILEGE_CREATE_DISPENSE,
      expect.objectContaining({ uuid: 'user-1' }),
    );
    expect(screen.queryByRole('button', { name: 'Register prescription manually' })).not.toBeInTheDocument();
  });

  it('hides the action when the user can dispense but cannot add orders', () => {
    mockUserHasAccess.mockImplementation((privilege) => privilege !== PRIVILEGE_ADD_ORDERS);

    render(<FillPrescriptionButton />);

    expect(mockUserHasAccess).toHaveBeenCalledWith(PRIVILEGE_ADD_ORDERS, expect.objectContaining({ uuid: 'user-1' }));
    expect(screen.queryByRole('button', { name: 'Register prescription manually' })).not.toBeInTheDocument();
  });
});
