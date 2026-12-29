import { launchWorkspace2, openmrsFetch, showModal, showSnackbar, UserHasAccess } from '@openmrs/esm-framework';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { useReactToPrint } from 'react-to-print';
import { renderWithSwr } from 'test-utils';
import { makeRoom, makeShift, readRows, startRosterServer } from '../../test-utils/roster-server';
import RosterPage from './roster-page.component';

vi.mock('react-to-print', () => ({ useReactToPrint: vi.fn() }));

const Address = () => <output aria-label="address">{useLocation().search}</output>;

const renderPage = (address = '/?month=2027-01') =>
  renderWithSwr(
    <MemoryRouter initialEntries={[address]}>
      <RosterPage />
      <Address />
    </MemoryRouter>,
  );

/** What each person has in the table, without the days when they do not work. */
const readRoster = () => readRows().map((cells) => cells.filter(Boolean));
const readNames = () => readRows().map(([name]) => name);
const getSheet = () => vi.mocked(useReactToPrint).mock.lastCall[0].contentRef.current as HTMLElement;

describe('RosterPage', () => {
  const print = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime('2026-12-20T15:00:00Z');
    vi.mocked(useReactToPrint).mockReturnValue(print);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.mocked(UserHasAccess).mockImplementation(({ children }) => <>{children}</>);
  });

  it('shows what each person has in the month, with their hours', async () => {
    startRosterServer({
      shifts: [
        makeShift('rosa', '2027-01-04', { kind: 'nightGuard' }),
        makeShift('ana', '2027-01-04', { status: 'draft' }),
        makeShift('ana', '2027-01-05', { status: 'suspended' }),
        makeShift('ana', '2027-02-01'),
      ],
    });
    renderPage();

    await screen.findByRole('button', { name: 'Ana Coquinche Noa' });
    expect(screen.getAllByRole('columnheader')).toHaveLength(34);
    expect(readRoster()).toEqual([
      [
        'Ana Coquinche Noa',
        'MTurno mañana, 07:00 - 13:00, Consultorio 2, Borrador',
        'MTurno mañana, 07:00 - 13:00, Consultorio 2, Suspendido',
        '1',
        '6',
      ],
      ['Rosa Quispe Huanca', 'GNGuardia nocturna, 19:00 - 07:00, Consultorio 2, Publicado', '1', '12'],
    ]);
    // Each shift is under its day.
    expect(readRows()[1][4]).toContain('Guardia nocturna');
  });

  it('marks who has something to look at before publishing', async () => {
    startRosterServer({
      rooms: [makeRoom()],
      shifts: [makeShift('ana', '2027-01-04'), makeShift('rosa', '2027-01-09')],
    });
    renderPage();

    await screen.findByRole('button', { name: 'Ana Coquinche Noa' });
    // The ninth is a Saturday, when the room does not open.
    const warning = await screen.findByRole('img', { name: 'Por revisar' });
    expect(within(warning.closest('tr')).getByRole('button', { name: 'Rosa Quispe Huanca' })).toBeInTheDocument();
  });

  it('goes from one month to another, and keeps the month in the address', async () => {
    const user = userEvent.setup();
    startRosterServer({ shifts: [makeShift('ana', '2027-01-04'), makeShift('rosa', '2026-12-04')] });
    renderPage();

    await screen.findByRole('button', { name: 'Ana Coquinche Noa' });
    await user.click(screen.getByRole('button', { name: 'Mes anterior' }));
    expect(await screen.findByRole('button', { name: 'Rosa Quispe Huanca' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ana Coquinche Noa' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('address')).toHaveTextContent('?month=2026-12');
    expect(screen.getByRole('group', { name: 'Mes' })).toHaveTextContent('December 2026');
  });

  it.each(['/', '/?month=2026-13', '/?month=yesterday'])('starts with the current month in %s', async (address) => {
    startRosterServer({ shifts: [makeShift('rosa', '2026-12-04')] });
    renderPage(address);

    expect(await screen.findByRole('button', { name: 'Rosa Quispe Huanca' })).toBeInTheDocument();
  });

  it('finds a person and a room, and always lets one go back', async () => {
    const user = userEvent.setup();
    startRosterServer({
      shifts: [
        makeShift('ana', '2027-01-04'),
        makeShift('ana', '2027-01-05', { locationName: 'UPSS - EMERGENCIA', locationUuid: 'emergency' }),
        makeShift('rosa', '2027-01-04'),
      ],
    });
    renderPage();

    await screen.findByRole('button', { name: 'Ana Coquinche Noa' });
    await user.selectOptions(screen.getByRole('combobox', { name: 'Ambiente' }), 'UPSS - EMERGENCIA');
    expect(readRoster()).toEqual([
      ['Ana Coquinche Noa', 'MTurno mañana, 07:00 - 13:00, UPSS - EMERGENCIA, Publicado', '1', '6'],
    ]);
    await user.type(screen.getByRole('searchbox', { name: 'Buscar profesional' }), 'rosa');
    expect(screen.getByText('Nothing matches the search or the filters.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(readNames()).toEqual(['Ana Coquinche Noa', 'Rosa Quispe Huanca']);
  });

  it('opens what somebody has, and the form for new shifts', async () => {
    const user = userEvent.setup();
    startRosterServer({ shifts: [makeShift('ana', '2027-01-04')] });
    renderPage();

    await user.click(await screen.findByRole('button', { name: 'Ana Coquinche Noa' }));
    expect(launchWorkspace2).toHaveBeenLastCalledWith('person-shifts', {
      month: '2027-01',
      providerName: 'Ana Coquinche Noa',
      providerUuid: 'ana',
    });
    await user.click(screen.getByRole('button', { name: 'Programar turnos' }));
    expect(launchWorkspace2).toHaveBeenLastCalledWith('shift-form', { month: '2027-01' });
  });

  it('publishes the drafts that are in sight', async () => {
    const user = userEvent.setup();
    const drafts = [
      makeShift('ana', '2027-01-04', { status: 'draft' }),
      makeShift('rosa', '2027-01-04', { status: 'draft' }),
    ];
    startRosterServer({ shifts: [...drafts, makeShift('ana', '2027-01-05')] });
    renderPage();

    expect(await screen.findByRole('button', { name: 'Publicar borradores (2)' })).toBeInTheDocument();
    expect(screen.queryByText('Hay turnos sin publicar')).not.toBeInTheDocument();
    await user.type(screen.getByRole('searchbox', { name: 'Buscar profesional' }), 'rosa');
    await user.click(screen.getByRole('button', { name: 'Publicar borradores (1)' }));
    expect(showModal).toHaveBeenCalledWith(
      'publish-roster-modal',
      expect.objectContaining({ month: '2027-01', shifts: [drafts[1]] }),
    );
  });

  it('says that a month that has already started has drafts', async () => {
    startRosterServer({ shifts: [makeShift('rosa', '2026-12-29', { status: 'draft' })] });
    renderPage('/');

    expect(await screen.findByText('Hay turnos sin publicar')).toBeInTheDocument();
  });

  it('prints only what is published, without what has to be reviewed', async () => {
    const user = userEvent.setup();
    startRosterServer({
      rooms: [makeRoom()],
      shifts: [makeShift('ana', '2027-01-09'), makeShift('rosa', '2027-01-04', { status: 'draft' })],
    });
    renderPage();

    await screen.findByRole('img', { name: 'Por revisar' });
    const sheet = getSheet();
    expect(sheet).toHaveTextContent('Programación de turnos de January 2027');
    expect(sheet).toHaveTextContent('Synthetic hospital');
    expect(sheet).toHaveTextContent('Ana Coquinche Noa');
    expect(sheet).not.toHaveTextContent('Rosa Quispe Huanca');
    expect(sheet.querySelector('svg')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Print' }));
    expect(print).toHaveBeenCalled();
    vi.mocked(useReactToPrint).mock.lastCall[0].onPrintError('print', new Error('Synthetic failure'));
    expect(showSnackbar).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'error', title: 'No se pudo imprimir el rol' }),
    );
  });

  it('lets others consult the month without changing it', async () => {
    startRosterServer({
      shifts: [makeShift('ana', '2027-01-04', { status: 'draft' }), makeShift('ana', '2027-01-05')],
    });
    vi.mocked(UserHasAccess).mockImplementation(({ fallback }) => <>{fallback}</>);
    renderPage();

    expect(await screen.findByRole('button', { name: 'Ana Coquinche Noa' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Print' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Programar turnos' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Publicar borradores/ })).not.toBeInTheDocument();
  });

  it('invites to start when the month has nobody', async () => {
    startRosterServer();
    renderPage();

    expect(await screen.findByText('Aún no hay turnos programados en este mes.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Print' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Programar turnos' })).toBeEnabled();
  });

  it('reads the shifts of when everything was together, until each person has their own', async () => {
    startRosterServer({
      former: {
        shifts: [
          { ...makeShift('ana', '2027-01-04'), kind: undefined },
          makeShift('rosa', '2027-01-04'),
          makeShift('rosa', '2027-02-04'),
        ],
      },
      shifts: [makeShift('rosa', '2027-01-05', { kind: 'afternoon' })],
    });
    renderPage();

    await screen.findByRole('button', { name: 'Ana Coquinche Noa' });
    expect(readRoster()).toEqual([
      ['Ana Coquinche Noa', 'OOtro horario, 07:00 - 13:00, Consultorio 2, Publicado', '1', '6'],
      ['Rosa Quispe Huanca', 'TTurno tarde, 13:00 - 19:00, Consultorio 2, Publicado', '1', '6'],
    ]);
  });

  it('says that the month could not be read, instead of showing nobody', async () => {
    startRosterServer();
    vi.mocked(openmrsFetch).mockRejectedValue(new Error('Synthetic failure'));
    renderPage();

    expect(await screen.findByText(/error state/i)).toBeInTheDocument();
    expect(screen.queryByText('Aún no hay turnos programados en este mes.')).not.toBeInTheDocument();
  });

  it('names the setting that is damaged', async () => {
    const { write } = startRosterServer({ shifts: [makeShift('ana', '2027-01-04')] });
    write('sihsalus.staffScheduling.2027-01.rosa', '{"shifts": [');
    renderPage();

    expect(await screen.findByText('La programación guardada está dañada')).toBeInTheDocument();
    expect(screen.getByText(/sihsalus\.staffScheduling\.2027-01\.rosa/)).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('keeps the month in sight when it cannot be read again', async () => {
    const user = userEvent.setup();
    startRosterServer({ shifts: [makeShift('ana', '2027-01-04')] });
    renderPage();

    await screen.findByRole('button', { name: 'Ana Coquinche Noa' });
    vi.mocked(openmrsFetch).mockRejectedValue(new Error('Synthetic failure'));
    await user.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(await screen.findByText('No se pudo actualizar el rol')).toBeInTheDocument();
    await waitFor(() => expect(readNames()).toEqual(['Ana Coquinche Noa']));
  });
});
