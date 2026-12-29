// Adapted from OpenMRS patient-management df9d1478f6786ca65541f1a6b6ffdb91f8223fb2 (MPL-2.0).

import { launchWorkspace2, openmrsFetch } from '@openmrs/esm-framework';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { renderWithSwr } from 'test-utils';
import { readRows, startBedServer } from '../../test-utils/bed-server';
import BedAdministrationTable from './bed-administration-table.component';

const renderPage = (address = '/') =>
  renderWithSwr(
    <MemoryRouter initialEntries={[address]}>
      <BedAdministrationTable />
    </MemoryRouter>,
  );

const getNumbers = () => readRows().map(([number]) => number);

describe('BedAdministrationTable', () => {
  it('shows the beds of every ward, with their status and what they have', async () => {
    startBedServer();
    renderPage();

    await screen.findByText('M-01');
    expect(screen.getAllByRole('columnheader').map(({ textContent }) => textContent)).toEqual([
      'Bed',
      'Status',
      'Ward',
      'Type',
    ]);
    expect(readRows()).toEqual([
      ['M-01', 'Available', 'Men', 'StandardWith oxígeno'],
      ['M-02', 'Occupied', 'Men', 'Standard'],
      ['M-10', 'Cleaning', 'Men', 'Electric'],
      ['W-01', 'Occupied', 'WomenDelivery room', 'Standard'],
    ]);
    expect(screen.getByText('1 of 4 beds available')).toBeInTheDocument();
  });

  it('does not ask the server for the names of the patients', async () => {
    startBedServer();
    renderPage();

    await screen.findByText('M-01');
    const [address] = vi.mocked(openmrsFetch).mock.calls[0];
    expect(address).toContain('patients:(uuid)');
    expect(address).not.toContain('v=full');
  });

  it('counts a bed with a patient as occupied, whatever its status says', async () => {
    const { hospital } = startBedServer();
    Object.assign(hospital.beds[0], { patients: 1 });
    renderPage();

    await screen.findByText('M-01');
    expect(readRows()[0]).toEqual(['M-01', 'Occupied', 'Men', 'StandardWith oxígeno']);
    expect(screen.getByText('0 of 4 beds available')).toBeInTheDocument();
  });

  it('shows that it is loading', () => {
    vi.mocked(openmrsFetch).mockReturnValue(new Promise(() => {}));
    renderPage();

    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('says that the beds could not be read, instead of showing none', async () => {
    vi.mocked(openmrsFetch).mockRejectedValue(new Error('Synthetic failure'));
    renderPage();

    expect(await screen.findByText(/error state/i)).toBeInTheDocument();
    expect(screen.queryByText('No beds have been added yet.')).not.toBeInTheDocument();
  });

  it('starts with an invitation to add the first bed', async () => {
    const user = userEvent.setup();
    startBedServer({ beds: [] });
    renderPage();

    expect(await screen.findByText('No beds have been added yet.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add bed' }));
    expect(launchWorkspace2).toHaveBeenCalledWith('bed-form-workspace', { wardUuid: undefined });
  });

  it('cannot add beds while the hospital has no wards', async () => {
    startBedServer({ beds: [], wards: [] });
    renderPage();

    expect(await screen.findByText(/there are no wards for inpatients/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add bed' })).toBeDisabled();
  });

  it('filters by status and by ward, and always lets one go back', async () => {
    const user = userEvent.setup();
    startBedServer();
    renderPage();

    await screen.findByText('M-01');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Status' }), 'Cleaning');
    expect(getNumbers()).toEqual(['M-10']);

    await user.selectOptions(screen.getByRole('combobox', { name: 'Ward' }), 'Women');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByText('Nothing matches the search or the filters.')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Status' })).toHaveValue('CLEANING');

    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(getNumbers()).toEqual(['M-01', 'M-02', 'M-10', 'W-01']);
    expect(screen.getByRole('combobox', { name: 'Ward' })).toHaveValue('');
  });

  it('finds a bed by what it has, also without its accents', async () => {
    const user = userEvent.setup();
    startBedServer();
    renderPage();

    await screen.findByText('M-01');
    await user.type(screen.getByRole('searchbox', { name: 'Search beds' }), 'oxigeno');
    expect(getNumbers()).toEqual(['M-01']);
  });

  it('opens with the ward of its address, and proposes it for a new bed', async () => {
    const user = userEvent.setup();
    startBedServer();
    renderPage('/?ward=men');

    await screen.findByText('M-01');
    expect(getNumbers()).toEqual(['M-01', 'M-02', 'M-10']);
    expect(screen.getByText('1 of 3 beds available')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Add bed' }));
    expect(launchWorkspace2).toHaveBeenCalledWith('bed-form-workspace', { wardUuid: 'men' });
  });

  it('lets one add the first bed of a ward that has none', async () => {
    const user = userEvent.setup();
    startBedServer();
    renderPage('/?ward=babies');

    expect(await screen.findByText('No beds have been added yet.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add bed' }));
    expect(launchWorkspace2).toHaveBeenCalledWith('bed-form-workspace', { wardUuid: 'babies' });
  });

  it('opens the form of the bed that is pressed', async () => {
    const user = userEvent.setup();
    startBedServer();
    renderPage();

    await user.click(await screen.findByRole('button', { name: 'M-10' }));
    expect(launchWorkspace2).toHaveBeenCalledWith('bed-form-workspace', { bedUuid: 'm-10' });
  });

  it('reads the beds again when asked', async () => {
    const user = userEvent.setup();
    const { hospital } = startBedServer();
    renderPage();

    await screen.findByText('M-01');
    hospital.beds[0].status = 'MAINTENANCE';
    await user.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(await screen.findByRole('cell', { name: 'Maintenance' })).toBeInTheDocument();
  });

  it('paginates the beds in the order of their numbers, and returns to the first page', async () => {
    const user = userEvent.setup();
    startBedServer({
      beds: Array.from({ length: 11 }, (_, index) => ({
        uuid: `synthetic-${index + 1}`,
        column: index + 1,
        number: `S-${index + 1}`,
        row: 1,
        status: 'AVAILABLE',
        tags: [],
        type: 'standard',
        ward: 'men',
      })),
    });
    renderPage();

    await screen.findByText('S-1');
    expect(getNumbers()).toEqual(['S-1', 'S-2', 'S-3', 'S-4', 'S-5', 'S-6', 'S-7', 'S-8', 'S-9', 'S-10']);
    await user.click(screen.getByRole('button', { name: /next page/i }));
    expect(getNumbers()).toEqual(['S-11']);
    await user.click(screen.getByRole('button', { name: /previous page/i }));
    expect(getNumbers()).toHaveLength(10);
  });
});
