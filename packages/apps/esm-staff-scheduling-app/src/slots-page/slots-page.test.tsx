import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { renderWithSwr } from 'test-utils';
import { makeShift, startRosterServer } from '../../test-utils/roster-server';
import SlotsPage from './slots-page.component';

const renderPage = () =>
  renderWithSwr(
    <MemoryRouter initialEntries={['/?month=2027-01']}>
      <SlotsPage />
    </MemoryRouter>,
  );

const medicine = {
  endTime: '10:00',
  serviceName: 'Medicina General',
  serviceUuid: 'medicine',
  slotMinutes: 30,
  startTime: '08:00',
};
const dentistry = { ...medicine, serviceName: 'Odontología', serviceUuid: 'dentistry' };

describe('SlotsPage', () => {
  it('shows the appointments that the published shifts offer', async () => {
    const user = userEvent.setup();
    startRosterServer({
      shifts: [
        makeShift('rosa', '2027-01-05', { ...medicine, capacityPerSlot: 2 }),
        makeShift('ana', '2027-01-04', dentistry),
        makeShift('ana', '2027-01-05', { ...dentistry, status: 'draft' }),
        makeShift('ana', '2027-01-06', { ...dentistry, status: 'suspended' }),
        // A guard has no appointments.
        makeShift('luis', '2027-01-04', { kind: 'nightGuard' }),
      ],
    });
    renderPage();

    expect(await screen.findByText('Rosa Quispe Huanca')).toBeInTheDocument();
    expect(screen.getAllByText(/Coquinche|Quispe|Tapullima/).map(({ textContent }) => textContent)).toEqual([
      'Ana Coquinche Noa',
      'Rosa Quispe Huanca',
    ]);
    expect(screen.getByText('Cupos de los turnos publicados: 12. Citas todavía no los usa.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Details of Tue, Jan 5, Rosa Quispe Huanca' }));
    const times = within(screen.getByText('09:30').closest('ul')).getAllByRole('listitem');
    expect(times.map(({ textContent }) => textContent)).toEqual(['08:00', '08:30', '09:00', '09:30']);
    expect(screen.getByText('Pacientes en cada cupo: 2')).toBeInTheDocument();
  });

  it('finds the ones of a service', async () => {
    const user = userEvent.setup();
    startRosterServer({
      shifts: [makeShift('rosa', '2027-01-05', medicine), makeShift('ana', '2027-01-04', dentistry)],
    });
    renderPage();

    await screen.findByText('Rosa Quispe Huanca');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Servicio' }), 'Odontología');
    expect(screen.queryByText('Rosa Quispe Huanca')).not.toBeInTheDocument();
    expect(screen.getByText('Ana Coquinche Noa')).toBeInTheDocument();
  });

  it('says that no shift offers appointments', async () => {
    startRosterServer({ shifts: [makeShift('ana', '2027-01-04')] });
    renderPage();

    expect(await screen.findByText('Ningún turno publicado de este mes ofrece cupos.')).toBeInTheDocument();
  });
});
