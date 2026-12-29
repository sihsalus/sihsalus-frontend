import { openmrsFetch, UserHasAccess } from '@openmrs/esm-framework';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithSwr } from 'test-utils';
import { getPanelProps, makeShift, startRosterServer } from '../../test-utils/roster-server';
import PersonShifts from './person-shifts.workspace';

const ana = { month: '2027-01', providerName: 'Ana Coquinche Noa', providerUuid: 'ana' };

const renderPanel = () => {
  const props = { ...getPanelProps(), workspaceProps: ana };
  renderWithSwr(<PersonShifts {...props} />);
  return props;
};

describe('PersonShifts', () => {
  afterEach(() => {
    vi.mocked(UserHasAccess).mockImplementation(({ children }) => <>{children}</>);
  });

  it('shows the shifts of one person, in their order', async () => {
    const user = userEvent.setup();
    const later = makeShift('ana', '2027-01-20', { kind: 'nightGuard', notes: 'Reemplaza a otra persona' });
    const first = makeShift('ana', '2027-01-04', {
      endTime: '10:00',
      serviceName: 'Medicina General',
      serviceUuid: 'medicine',
      status: 'draft',
    });
    startRosterServer({ shifts: [later, first, makeShift('rosa', '2027-01-05')] });
    const { launchChildWorkspace } = renderPanel();

    await screen.findByRole('button', { name: 'Mon, Jan 4' });
    expect(screen.getAllByRole('listitem').map(({ textContent }) => textContent)).toEqual([
      'Mon, Jan 4BorradorTurno mañana, 07:00 - 10:00 (3 h)Consultorio 2Medicina General · 9 cupos',
      'Wed, Jan 20PublicadoGuardia nocturna, 19:00 - 07:00 (12 h)Consultorio 2Reemplaza a otra persona',
    ]);
    expect(screen.getByText('Horas del mes: 15 de 150')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Mon, Jan 4' }));
    expect(launchChildWorkspace).toHaveBeenLastCalledWith('shift-form', { ...ana, shiftId: first.id });
    await user.click(screen.getByRole('button', { name: 'Programar turnos' }));
    expect(launchChildWorkspace).toHaveBeenLastCalledWith('shift-form', { ...ana, shiftId: undefined });
  });

  it('lets others consult them without changing them', async () => {
    vi.mocked(UserHasAccess).mockImplementation(({ fallback }) => <>{fallback}</>);
    startRosterServer({ shifts: [makeShift('ana', '2027-01-04')] });
    renderPanel();

    expect(await screen.findByText('Mon, Jan 4')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('says that they could not be read, instead of showing none', async () => {
    startRosterServer();
    vi.mocked(openmrsFetch).mockRejectedValue(new Error('Synthetic failure'));
    renderPanel();

    expect(await screen.findByText(/error state/i)).toBeInTheDocument();
    expect(screen.queryByText('Aún no hay turnos programados en este mes.')).not.toBeInTheDocument();
  });
});
