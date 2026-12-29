import { showModal, showSnackbar, Workspace2 } from '@openmrs/esm-framework';
import { type RemovalModalProps } from '@openmrs/esm-patient-common-lib';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithSwr } from 'test-utils';
import { getPanelProps, makeRoom, makeShift, startRosterServer } from '../../test-utils/roster-server';
import ShiftForm, { type ShiftFormProps } from './shift-form.workspace';

type User = ReturnType<typeof userEvent.setup>;

const ana = { providerName: 'Ana Coquinche Noa', providerUuid: 'ana' };

const renderForm = (workspaceProps: Partial<ShiftFormProps> = {}) => {
  const props = { ...getPanelProps(), workspaceProps: { month: '2027-01', ...workspaceProps } };
  renderWithSwr(<ShiftForm {...props} />);
  return props;
};

const findKind = () => screen.findByRole('combobox', { name: 'Tipo de turno' });
const getDay = (name: string) => screen.getByRole('checkbox', { name });
const save = (user: User) => user.click(screen.getByRole('button', { name: 'Save' }));

/** The kind and the room of new shifts, which are the only things without a proposal. */
async function fill(user: User, kind: string) {
  await user.selectOptions(await findKind(), kind);
  await user.selectOptions(screen.getByRole('combobox', { name: 'Ambiente' }), 'Consultorio 2');
}

describe('ShiftForm', () => {
  it('gives somebody the same shift in several days, and is ready for the next ones', async () => {
    const user = userEvent.setup();
    const { read, sent } = startRosterServer();
    const { closeWorkspace } = renderForm();

    await findKind();
    await user.type(screen.getByRole('combobox', { name: 'Profesional' }), 'quispe');
    await user.click(await screen.findByText('Rosa Quispe Huanca'));
    await fill(user, 'Turno mañana');
    expect(screen.getByLabelText('Empieza')).toHaveValue('07:00');
    expect(screen.getByLabelText('Termina')).toHaveValue('13:00');
    await user.click(getDay('Monday, January 4'));
    await user.click(getDay('Wednesday, January 6'));
    expect(screen.getByText('Horas del mes: 12 de 150')).toBeInTheDocument();
    await save(user);

    // What was saved is now part of the calendar.
    expect(await screen.findByRole('checkbox', { name: 'Monday, January 4, Turno mañana' })).toBeDisabled();
    expect(sent).toEqual(['2027-01.rosa']);
    const { shifts } = read('2027-01.rosa');
    expect(shifts).toMatchObject(
      ['2027-01-04', '2027-01-06'].map((date) => ({
        date,
        endTime: '13:00',
        kind: 'morning',
        locationName: 'Consultorio 2',
        locationUuid: 'office',
        providerName: 'Rosa Quispe Huanca',
        serviceUuid: '',
        startTime: '07:00',
        status: 'draft',
      })),
    );
    expect(new Set(shifts.map(({ id }) => id)).size).toBe(2);
    expect(showSnackbar).toHaveBeenCalledWith({
      kind: 'success',
      subtitle: 'Rosa Quispe Huanca',
      title: 'Turnos guardados',
    });
    expect(closeWorkspace).not.toHaveBeenCalled();

    // Pressing again by mistake does not repeat them.
    await save(user);
    expect(await screen.findByText('Elija al menos un día')).toBeInTheDocument();
    expect(sent).toHaveLength(1);
  });

  it('only offers the days when the person is free', async () => {
    const user = userEvent.setup();
    startRosterServer({
      shifts: [
        makeShift('ana', '2027-01-04', { kind: 'nightGuard' }),
        makeShift('ana', '2027-01-06', { status: 'suspended' }),
        makeShift('luis', '2027-01-07'),
      ],
    });
    renderForm(ana);

    await user.selectOptions(await findKind(), 'Guardia nocturna');
    expect(screen.getByLabelText('Empieza')).toHaveValue('19:00');
    expect(getDay('Monday, January 4, Guardia nocturna')).toBeDisabled();
    expect(getDay('Tuesday, January 5')).toBeEnabled();
    await user.selectOptions(await findKind(), 'Turno mañana');
    expect(getDay('Monday, January 4, Guardia nocturna')).toBeEnabled();

    fireEvent.change(screen.getByLabelText('Termina'), { target: { value: '20:00' } });
    await user.click(screen.getByRole('button', { name: 'Lunes a viernes' }));
    expect(getDay('Monday, January 4, Guardia nocturna')).toBeDisabled();
    expect(getDay('Monday, January 4, Guardia nocturna')).not.toBeChecked();
    expect(getDay('Wednesday, January 6')).toBeChecked();
    expect(getDay('Saturday, January 9')).not.toBeChecked();
    expect(screen.getAllByRole('checkbox', { checked: true })).toHaveLength(20);
    await user.click(screen.getByRole('button', { name: 'Ninguno' }));
    expect(screen.queryAllByRole('checkbox', { checked: true })).toHaveLength(0);
  });

  it('notices that the chosen days are no longer free with other hours', async () => {
    const user = userEvent.setup();
    const { sent } = startRosterServer({ shifts: [makeShift('ana', '2027-01-04', { kind: 'afternoon' })] });
    renderForm(ana);

    await fill(user, 'Turno mañana');
    await user.click(getDay('Monday, January 4, Turno tarde'));
    await user.selectOptions(await findKind(), 'Guardia diurna');
    await save(user);
    expect(await screen.findByText('Ya tiene un turno a esa hora: días 4.')).toBeInTheDocument();
    expect(sent).toEqual([]);
  });

  it('does not give two shifts at once when somebody else saves one meanwhile', async () => {
    const user = userEvent.setup();
    const { read, sent, write } = startRosterServer();
    renderForm(ana);

    await fill(user, 'Turno mañana');
    await user.click(getDay('Monday, January 4'));
    write(
      'sihsalus.staffScheduling.2027-01.ana',
      JSON.stringify({ shifts: [makeShift('ana', '2027-01-04', { kind: 'dayGuard' })] }),
    );
    await save(user);

    expect(await screen.findByText('Otra persona le dio un turno a esa hora. Revise los días.')).toBeInTheDocument();
    expect(await screen.findByRole('checkbox', { name: 'Monday, January 4, Guardia diurna' })).toBeChecked();
    expect(sent).toEqual([]);
    expect(read('2027-01.ana').shifts).toHaveLength(1);
  });

  it('proposes how long each patient takes in the service, and counts who can come', async () => {
    const user = userEvent.setup();
    const { read } = startRosterServer();
    renderForm(ana);

    await fill(user, 'Otro horario');
    expect(screen.getByLabelText('Empieza')).toHaveValue('');
    fireEvent.change(screen.getByLabelText('Empieza'), { target: { value: '08:00' } });
    fireEvent.change(screen.getByLabelText('Termina'), { target: { value: '12:00' } });
    expect(screen.queryByRole('textbox', { name: 'Minutos por cupo' })).not.toBeInTheDocument();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Servicio' }), 'Medicina General');
    expect(screen.getByRole('textbox', { name: 'Minutos por cupo' })).toHaveValue('30');
    await user.click(getDay('Monday, January 4'));
    await user.click(getDay('Tuesday, January 5'));
    expect(screen.getByText('Pacientes que podrán venir: 16')).toBeInTheDocument();

    const minutes = screen.getByRole('textbox', { name: 'Minutos por cupo' });
    await user.clear(minutes);
    await user.type(minutes, '0');
    await save(user);
    expect(await screen.findByText('Escriba un número entero mayor que cero')).toBeInTheDocument();
    await user.clear(minutes);
    await user.type(minutes, '20');
    await save(user);
    await waitFor(() => expect(read('2027-01.ana')?.shifts).toHaveLength(2));
    expect(read('2027-01.ana').shifts[0]).toMatchObject({
      capacityPerSlot: 1,
      serviceName: 'Medicina General',
      serviceUuid: 'medicine',
      slotMinutes: 20,
    });
  });

  it('warns of what the norm limits, without stopping whoever has a reason', async () => {
    const user = userEvent.setup();
    const { sent } = startRosterServer({
      rooms: [makeRoom()],
      shifts: [makeShift('ana', '2026-12-31', { kind: 'nightGuard' })],
    });
    renderForm(ana);

    await fill(user, 'Guardia diurna');
    expect(screen.queryByText('Revise antes de publicar')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Todos' }));
    expect(
      await screen.findByText(
        /Suma 372 horas y la jornada del mes es de 150\. Más de 12 horas seguidas: días 1\. Ambiente no disponible a esa hora: días 2, 3, 9, 10/,
      ),
    ).toBeInTheDocument();
    await save(user);
    await waitFor(() => expect(sent).toEqual(['2027-01.ana']));
  });

  it('asks for what is missing next to its field', async () => {
    const user = userEvent.setup();
    const { sent } = startRosterServer();
    renderForm();

    await findKind();
    await save(user);
    expect(await screen.findByText('Elija a un profesional')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Tipo de turno' })).toBeInvalid();
    expect(screen.getByLabelText('Empieza')).toBeInvalid();
    expect(screen.getByRole('combobox', { name: 'Ambiente' })).toBeInvalid();
    expect(screen.getByText('Elija al menos un día')).toBeInTheDocument();
    expect(sent).toEqual([]);
  });

  it('keeps what was typed when the server refuses it', async () => {
    const user = userEvent.setup();
    const { refused, sent } = startRosterServer();
    const { closeWorkspace } = renderForm(ana);

    await fill(user, 'Turno tarde');
    await user.click(getDay('Monday, January 4'));
    await user.type(screen.getByRole('textbox', { name: 'Notas (opcional)' }), 'Reemplazo');
    refused.add('2027-01.ana');
    await save(user);

    expect(await screen.findByText('No se pudieron guardar los turnos')).toBeInTheDocument();
    expect(getDay('Monday, January 4')).toBeChecked();
    expect(screen.getByRole('textbox', { name: 'Notas (opcional)' })).toHaveValue('Reemplazo');
    expect(vi.mocked(Workspace2).mock.lastCall[0].hasUnsavedChanges).toBe(true);
    expect(sent).toEqual([]);
    expect(closeWorkspace).not.toHaveBeenCalled();
  });

  it('moves a shift to another day, and leaves the others as they are', async () => {
    const user = userEvent.setup();
    const saved = makeShift('ana', '2027-01-04', { notes: 'Con tópico' });
    const other = makeShift('ana', '2027-01-05');
    const { read } = startRosterServer({ shifts: [saved, other] });
    const { closeWorkspace } = renderForm({ shiftId: saved.id });

    expect(await findKind()).toHaveValue('morning');
    expect(screen.getByRole('textbox', { name: 'Notas (opcional)' })).toHaveValue('Con tópico');
    expect(screen.queryByRole('button', { name: 'Lunes a viernes' })).not.toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Monday, January 4' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Tuesday, January 5, Turno mañana' })).toBeDisabled();
    await user.click(screen.getByRole('radio', { name: 'Thursday, January 7' }));
    expect(screen.getByRole('radio', { name: 'Monday, January 4' })).not.toBeChecked();
    await user.click(screen.getByRole('radio', { name: 'Suspendido' }));
    await save(user);

    await waitFor(() => expect(closeWorkspace).toHaveBeenCalledWith({ discardUnsavedChanges: true }));
    expect(read('2027-01.ana').shifts).toEqual([
      other,
      { ...saved, id: expect.any(String), date: '2027-01-07', status: 'suspended' },
    ]);
  });

  it('keeps the name of a room and of a service that can no longer be chosen', async () => {
    const user = userEvent.setup();
    const saved = makeShift('ana', '2027-01-04', {
      locationName: 'Consultorio antiguo',
      locationUuid: 'closed',
      serviceName: 'Servicio antiguo',
      serviceUuid: 'former',
    });
    const { read } = startRosterServer({ shifts: [saved] });
    const { closeWorkspace } = renderForm({ shiftId: saved.id });

    await findKind();
    expect(screen.getByRole('combobox', { name: 'Ambiente' })).toHaveDisplayValue('Consultorio antiguo');
    await user.selectOptions(await findKind(), 'Turno tarde');
    await save(user);
    await waitFor(() => expect(closeWorkspace).toHaveBeenCalled());
    expect(read('2027-01.ana').shifts).toMatchObject([
      { kind: 'afternoon', locationName: 'Consultorio antiguo', serviceName: 'Servicio antiguo' },
    ]);
  });

  it('removes a shift only after a confirmation', async () => {
    const user = userEvent.setup();
    const saved = makeShift('ana', '2027-01-04');
    const { read, sent } = startRosterServer({ shifts: [saved, makeShift('ana', '2027-01-05')] });
    const { closeWorkspace } = renderForm({ shiftId: saved.id });

    await user.click(await screen.findByRole('button', { name: 'Eliminar turno' }));
    expect(sent).toEqual([]);
    const [name, props] = vi.mocked(showModal).mock.lastCall;
    expect(name).toBe('staff-scheduling-removal-modal');
    expect(props).toMatchObject({ title: '¿Eliminar el turno del Mon, Jan 4?' });
    await act(async () => {
      await (props as unknown as RemovalModalProps).onRemove('');
    });
    expect(read('2027-01.ana').shifts.map(({ date }) => date)).toEqual(['2027-01-05']);
    expect(closeWorkspace).toHaveBeenCalledWith({ discardUnsavedChanges: true });
  });

  it('says that somebody else removed the shift', async () => {
    startRosterServer({ shifts: [makeShift('ana', '2027-01-04')] });
    renderForm({ shiftId: 'gone' });

    expect(await screen.findByText('This is no longer here')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
  });

  it('says that nobody has the name that was typed', async () => {
    const user = userEvent.setup();
    startRosterServer();
    renderForm();

    await findKind();
    await user.type(screen.getByRole('combobox', { name: 'Profesional' }), 'zzz');
    expect(await screen.findByText('Ningún profesional tiene ese nombre.')).toBeInTheDocument();
    // An account that belongs to nobody cannot work in a shift.
    await user.clear(screen.getByRole('combobox', { name: 'Profesional' }));
    await user.type(screen.getByRole('combobox', { name: 'Profesional' }), 'rosa');
    await screen.findByText('Rosa Quispe Huanca');
    expect(within(screen.getByRole('listbox', { hidden: true })).getAllByRole('option', { hidden: true })).toHaveLength(
      1,
    );
  });
});
