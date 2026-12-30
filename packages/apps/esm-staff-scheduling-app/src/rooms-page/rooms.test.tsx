import { launchWorkspace2, showModal, showSnackbar, UserHasAccess } from '@openmrs/esm-framework';
import { type RemovalModalProps } from '@openmrs/esm-patient-common-lib';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithSwr } from 'test-utils';
import { getPanelProps, makeRoom, readRows, startRosterServer } from '../../test-utils/roster-server';
import RoomForm, { type RoomFormProps } from './room-form.workspace';
import RoomsPage from './rooms-page.component';

const renderForm = (workspaceProps: RoomFormProps = {}) => {
  const props = { ...getPanelProps(), workspaceProps };
  renderWithSwr(<RoomForm {...props} />);
  return props;
};

const findPlace = () => screen.findByRole('combobox', { name: 'Ambiente' });
const save = (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole('button', { name: 'Save' }));
const setTime = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

const emergency = { id: 'emergency-hours', locationName: 'UPSS - EMERGENCIA', locationUuid: 'emergency' };

describe('RoomsPage', () => {
  afterEach(() => {
    vi.mocked(UserHasAccess).mockImplementation(({ children }) => <>{children}</>);
  });

  it('shows when each room is open', async () => {
    startRosterServer({
      rooms: [
        makeRoom({ ...emergency, daysOfWeek: [0, 1, 2, 3, 4, 5, 6], endTime: '07:00' }),
        makeRoom({ active: false, daysOfWeek: [0, 2], validFrom: '2027-01-15', validUntil: '2027-06-30' }),
      ],
    });
    renderWithSwr(<RoomsPage />);

    await screen.findByRole('button', { name: 'Consultorio 2' });
    expect(readRows()).toEqual([
      ['Consultorio 2', 'Tue, Sun', '07:00 - 19:00', expect.stringMatching(/^Del .*15.* al .*30.*$/), 'No disponible'],
      ['UPSS - EMERGENCIA', 'Todos', 'Las 24 horas', 'Siempre', 'Disponible'],
    ]);
  });

  it('opens the form of new hours and of the ones that a room has', async () => {
    const user = userEvent.setup();
    startRosterServer({ rooms: [makeRoom()] });
    renderWithSwr(<RoomsPage />);

    await user.click(await screen.findByRole('button', { name: 'Consultorio 2' }));
    expect(launchWorkspace2).toHaveBeenLastCalledWith('room-form', { roomId: 'office-hours' });
    await user.click(screen.getByRole('button', { name: 'Agregar horario' }));
    expect(launchWorkspace2).toHaveBeenLastCalledWith('room-form', {});
  });

  it('lets others consult the rooms without changing them', async () => {
    startRosterServer({ rooms: [makeRoom()] });
    vi.mocked(UserHasAccess).mockImplementation(({ fallback }) => <>{fallback}</>);
    renderWithSwr(<RoomsPage />);

    expect(await screen.findByText('Consultorio 2')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Consultorio 2' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Agregar horario' })).not.toBeInTheDocument();
  });
});

describe('RoomForm', () => {
  it('adds the hours of a room, without losing the ones that somebody else added', async () => {
    const user = userEvent.setup();
    const { read, write } = startRosterServer();
    const { closeWorkspace } = renderForm();

    await user.selectOptions(await findPlace(), 'UPSS - EMERGENCIA');
    expect(screen.getByRole('checkbox', { name: 'Saturday' })).not.toBeChecked();
    await user.click(screen.getByRole('checkbox', { name: 'Saturday' }));
    setTime('Abre', '08:00');
    setTime('Cierra', '14:00');
    write('sihsalus.staffScheduling.rooms', JSON.stringify({ resourceAvailabilities: [makeRoom()] }));
    await save(user);

    await waitFor(() => expect(closeWorkspace).toHaveBeenCalledWith({ discardUnsavedChanges: true }));
    const { resourceAvailabilities } = read('rooms');
    expect(resourceAvailabilities).toHaveLength(2);
    expect(resourceAvailabilities[0]).toEqual(makeRoom());
    expect({ ...resourceAvailabilities[1], daysOfWeek: [...resourceAvailabilities[1].daysOfWeek].sort() }).toEqual({
      id: expect.any(String),
      active: true,
      daysOfWeek: [1, 2, 3, 4, 5, 6],
      endTime: '14:00',
      locationName: 'UPSS - EMERGENCIA',
      locationUuid: 'emergency',
      startTime: '08:00',
    });
    expect(showSnackbar).toHaveBeenCalledWith({
      kind: 'success',
      subtitle: 'UPSS - EMERGENCIA',
      title: 'Horario guardado',
    });
  });

  it('changes the dates and the state of a room', async () => {
    const user = userEvent.setup();
    const { read, sent } = startRosterServer({ rooms: [makeRoom({ validFrom: '2027-01-15' })] });
    const { closeWorkspace } = renderForm({ roomId: 'office-hours' });

    expect(await findPlace()).toHaveValue('office');
    fireEvent.change(screen.getByLabelText('Hasta (opcional)'), { target: { value: '2027-01-14' } });
    await user.click(screen.getByRole('checkbox', { name: 'Disponible' }));
    await save(user);
    expect(await screen.findByText('No puede ser antes de la fecha inicial')).toBeInTheDocument();
    expect(sent).toEqual([]);

    fireEvent.change(screen.getByLabelText('Hasta (opcional)'), { target: { value: '2027-06-30' } });
    await save(user);
    await waitFor(() => expect(closeWorkspace).toHaveBeenCalled());
    expect(read('rooms').resourceAvailabilities).toEqual([
      makeRoom({ active: false, validFrom: '2027-01-15', validUntil: '2027-06-30' }),
    ]);
  });

  it('asks for what is missing next to its field', async () => {
    const user = userEvent.setup();
    const { sent } = startRosterServer();
    renderForm();

    await findPlace();
    // From some days to all of them, and from all of them to none.
    await user.click(screen.getByRole('checkbox', { name: 'Todos' }));
    await user.click(screen.getByRole('checkbox', { name: 'Todos' }));
    await save(user);
    expect(await screen.findByText('Elija al menos un día')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Ambiente' })).toBeInvalid();
    expect(screen.getByLabelText('Abre')).toBeInvalid();
    expect(sent).toEqual([]);
  });

  it('keeps what was typed when the server refuses it', async () => {
    const user = userEvent.setup();
    const { refused } = startRosterServer({ rooms: [makeRoom()] });
    const { closeWorkspace } = renderForm({ roomId: 'office-hours' });

    await findPlace();
    setTime('Cierra', '13:00');
    refused.add('rooms');
    await save(user);
    expect(await screen.findByText('No se pudo guardar el horario')).toBeInTheDocument();
    expect(screen.getByLabelText('Cierra')).toHaveValue('13:00');
    expect(closeWorkspace).not.toHaveBeenCalled();
  });

  it('removes the hours of a room only after a confirmation', async () => {
    const user = userEvent.setup();
    const { read, sent } = startRosterServer({ rooms: [makeRoom(), makeRoom(emergency)] });
    const { closeWorkspace } = renderForm({ roomId: 'office-hours' });

    await user.click(await screen.findByRole('button', { name: 'Eliminar horario' }));
    expect(sent).toEqual([]);
    const [, props] = vi.mocked(showModal).mock.lastCall;
    expect(props).toMatchObject({ title: '¿Eliminar el horario de Consultorio 2?' });
    await act(async () => {
      await (props as unknown as RemovalModalProps).onRemove('');
    });
    expect(read('rooms').resourceAvailabilities.map(({ id }) => id)).toEqual(['emergency-hours']);
    expect(closeWorkspace).toHaveBeenCalled();
  });
});
