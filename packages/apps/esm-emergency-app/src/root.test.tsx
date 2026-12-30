import { launchWorkspace, UserHasAccess, useConfig, userHasAccess } from '@openmrs/esm-framework';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { mockConfig } from '../test-utils/queue-entry';
import type { Config } from './config-schema';
import { WORKSPACES } from './constants';
import EmergencyDashboard from './emergency-dashboard/emergency-dashboard.component';
import Root from './root.component';

vi.mock('react-router-dom', () => ({
  BrowserRouter: ({ children }: { children: ReactNode }) => <>{children}</>,
  Routes: ({ children }: { children: ReactNode }) => <>{children}</>,
  Route: ({ element, children }: { element?: ReactNode; children?: ReactNode }) => element ?? children,
}));

const formsPlace = 'Workspace Container';

beforeEach(() => {
  vi.mocked(useConfig<Config>).mockReturnValue(mockConfig);
  vi.mocked(userHasAccess).mockReturnValue(true);
  vi.mocked(UserHasAccess).mockReset();
});

it('shows the emergency dashboard, with a place for its forms', () => {
  render(<Root />);

  expect(screen.getByText(/emergency services/i)).toBeInTheDocument();
  expect(screen.getAllByText(formsPlace)).toHaveLength(1);
});

it('does not show the patients to whoever has no access to the emergency service', () => {
  vi.mocked(UserHasAccess).mockImplementation(({ fallback }) => <>{fallback}</>);
  render(<Root />);

  expect(screen.getByText('Sección no disponible para su usuario')).toBeInTheDocument();
  expect(screen.queryByText(/emergency services/i)).not.toBeInTheDocument();
});

describe('the dashboard in the home page', () => {
  it('does not add a place for the forms, because the home page has one and each would draw them', () => {
    render(<EmergencyDashboard />);
    expect(screen.getByText(/emergency services/i)).toBeInTheDocument();
    expect(screen.queryByText(formsPlace)).not.toBeInTheDocument();
  });

  it('starts the registration of a patient with its only button for it', async () => {
    const user = userEvent.setup();
    render(<EmergencyDashboard />);
    await user.click(screen.getByRole('button', { name: 'Add patient' }));
    expect(launchWorkspace).toHaveBeenCalledWith(WORKSPACES.EMERGENCY_WORKFLOW, expect.anything());
  });
});
