import { render, screen } from '@testing-library/react';
import useAppointmentsData from './appointments.resource';
import AppointmentsTile from './appointments-tile.component';

vi.mock('./appointments.resource', () => ({
  default: vi.fn(),
}));

const mockUseAppointmentsData = vi.mocked(useAppointmentsData);

describe('AppointmentsTile', () => {
  it('links the daily count to the appointments dashboard', () => {
    mockUseAppointmentsData.mockReturnValue({
      data: [{ uuid: 'appointment-1' }, { uuid: 'appointment-2' }],
      error: undefined,
      isLoading: false,
    } as ReturnType<typeof useAppointmentsData>);

    render(<AppointmentsTile />);

    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Scheduled For Today/i })).toHaveAttribute(
      'href',
      `${globalThis.spaBase}/home/appointments`,
    );
  });

  it('leaves cancelled appointments out, like the list of the day on the same page', () => {
    mockUseAppointmentsData.mockReturnValue({
      data: [
        { uuid: 'appointment-1', status: 'Scheduled' },
        { uuid: 'appointment-2', status: 'Cancelled' },
        { uuid: 'appointment-3', status: 'CheckedIn' },
      ],
      error: undefined,
      isLoading: false,
    } as ReturnType<typeof useAppointmentsData>);

    render(<AppointmentsTile />);

    expect(screen.getByText('2')).toBeInTheDocument();
  });

  it.each([
    ['while loading', { data: undefined, error: undefined, isLoading: true }],
    ['after an error', { data: undefined, error: new Error('request failed'), isLoading: false }],
  ])('does not present a false zero %s', (_situation, state) => {
    mockUseAppointmentsData.mockReturnValue(state as ReturnType<typeof useAppointmentsData>);

    render(<AppointmentsTile />);

    expect(screen.getByText('--')).toBeInTheDocument();
    expect(screen.queryByText('0')).not.toBeInTheDocument();
  });
});
