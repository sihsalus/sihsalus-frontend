import { Calendar, EventSchedule } from '@carbon/react/icons';
import { navigate, openmrsFetch, UserHasAccess, useLeftNav } from '@openmrs/esm-framework';
import { screen, waitFor } from '@testing-library/react';
import { renderWithSwr } from 'test-utils';
import { makeRoom, makeShift, startRosterServer } from '../test-utils/roster-server';
import { createLeftPanelLink } from './left-panel-link.component';
import Root from './root.component';

const goTo = (page: string) => window.history.replaceState(null, '', `/spa/staff-scheduling${page}`);

describe('Staff scheduling', () => {
  afterEach(() => {
    window.history.replaceState(null, '', '/');
    vi.mocked(UserHasAccess).mockImplementation(({ children }) => <>{children}</>);
  });

  it.each([
    ['?month=2027-01', 'Rol del mes', 'Ana Coquinche Noa'],
    ['/slots?month=2027-01', 'Cupos', 'Ningún turno publicado de este mes ofrece cupos.'],
    ['/rooms', 'Ambientes', 'Consultorio 2'],
  ])('shows the page of the address "%s"', async (address, title, content) => {
    startRosterServer({ rooms: [makeRoom()], shifts: [makeShift('ana', '2027-01-04')] });
    goTo(address);
    renderWithSwr(<Root />);

    expect(await screen.findByRole('heading', { level: 2, name: title })).toBeInTheDocument();
    expect((await screen.findAllByText(content)).length).toBeGreaterThan(0);
    expect(useLeftNav).toHaveBeenCalledWith({
      name: 'staff-scheduling-left-panel-slot',
      basePath: '/spa/staff-scheduling',
    });
  });

  it('does not read the shifts for whoever cannot open the page', async () => {
    startRosterServer({ shifts: [makeShift('ana', '2027-01-04')] });
    vi.mocked(UserHasAccess).mockImplementation(({ fallback }) => <>{fallback}</>);
    goTo('');
    renderWithSwr(<Root />);

    await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: '/spa/home' }));
    expect(openmrsFetch).not.toHaveBeenCalled();
    expect(screen.queryByRole('heading', { name: 'Rol del mes' })).not.toBeInTheDocument();
  });

  it.each([
    ['', 'monthRoster'],
    ['/?month=2027-01', 'monthRoster'],
    ['/slots', 'slots'],
  ])('marks in the menu the page of the address "%s"', (page, current) => {
    goTo(page);
    for (const config of [
      { icon: Calendar, path: '', title: 'monthRoster' },
      { icon: EventSchedule, path: 'slots', title: 'slots' },
    ]) {
      const Link = createLeftPanelLink(config);
      const { unmount } = renderWithSwr(<Link />);
      const link = screen.getByRole('link', { name: config.title });
      expect(link.getAttribute('aria-current')).toBe(config.title === current ? 'page' : null);
      expect(link).toHaveAttribute('href', ['/spa/staff-scheduling', config.path].filter(Boolean).join('/'));
      unmount();
    }
  });
});
