import { launchWorkspace2, navigate } from '@openmrs/esm-framework';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import Home from './home.component';

const mockLaunchWorkspace2 = vi.mocked(launchWorkspace2);
const mockNavigate = vi.mocked(navigate);

describe('Tamizajes home', () => {
  it('opens patient search and navigates to the selected patient screening history', async () => {
    const user = userEvent.setup();
    const closeWorkspace = vi.fn();

    render(<Home />);

    await user.click(screen.getByRole('button', { name: 'Buscar paciente' }));

    expect(mockLaunchWorkspace2).toHaveBeenCalledOnce();
    expect(mockLaunchWorkspace2).toHaveBeenCalledWith(
      'tamizajes-patient-search-workspace',
      expect.objectContaining({ initialQuery: '' }),
      {},
    );

    const workspaceProps = mockLaunchWorkspace2.mock.calls[0][1];
    workspaceProps.onPatientSelected('patient-uuid', {}, vi.fn(), closeWorkspace);

    expect(closeWorkspace).toHaveBeenCalledOnce();
    expect(mockNavigate).toHaveBeenCalledWith({
      to: '/openmrs/spa/patient/patient-uuid/chart/tamizajes',
    });
  });

  it('says which screenings are only planned, without an action that does nothing', () => {
    render(<Home />);

    for (const title of ['Tamizaje TB', 'Diabetes / riesgo cardiovascular', 'Salud mental']) {
      const screening = within(screen.getByRole('heading', { name: title }).closest('li'));
      expect(screening.getByText('Planificado')).toBeInTheDocument();
      expect(screening.queryByRole('button')).not.toBeInTheDocument();
    }
  });

  it('opens patient search from the available HIV history tile', () => {
    render(<Home />);

    const screening = within(screen.getByRole('heading', { name: 'Tamizaje VIH' }).closest('li'));
    fireEvent.click(screening.getByRole('button', { name: /^Seleccionar paciente y revisar/ }));

    expect(mockLaunchWorkspace2).toHaveBeenCalledOnce();
  });
});
