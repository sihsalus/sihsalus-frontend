import { launchWorkspace2, UserHasAccess } from '@openmrs/esm-framework';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithSwr } from 'test-utils';
import { readRows, startBillingServer } from '../../test-utils/billing-server';
import BillableServices from './billable-services.component';

const readNames = () => readRows().map(([name]) => name);

describe('BillableServices', () => {
  it('shows what each service costs, and with which payment methods', async () => {
    startBillingServer();
    renderWithSwr(<BillableServices />);

    await waitFor(() =>
      expect(readRows()).toEqual([
        ['ConsultationGeneral', 'PEN 10.00CashPEN 12.50Card', 'Enabled', '', 'Visits'],
        ['Laboratory A', 'PEN 18.00Card, Cash', 'Enabled', 'Blood count', ''],
        ['Surgery', 'PEN 1,234.50Cash', 'Disabled', '', ''],
        ['Ultrasound', 'No price', 'Enabled', '', ''],
      ]),
    );
    expect(screen.getAllByRole('columnheader').map(({ textContent }) => textContent)).toEqual([
      'Service',
      'Price',
      'Status',
      'Charged when ordering',
      'Type',
    ]);
    // Nobody pays for a disabled service, so it does not need a price.
    expect(screen.getByText('1 enabled services have no price')).toBeInTheDocument();
  });

  it('leaves out the columns that would be empty', async () => {
    startBillingServer({ services: [{ uuid: 'ultrasound', name: 'Ultrasound', prices: [], status: 'ENABLED' }] });
    renderWithSwr(<BillableServices />);

    await waitFor(() => expect(readRows()).toEqual([['Ultrasound', 'No price', 'Enabled']]));
    expect(screen.queryByRole('combobox', { name: 'Type' })).not.toBeInTheDocument();
  });

  it('finds the services by their names, the exam, the status, the price and the type', async () => {
    const user = userEvent.setup();
    startBillingServer();
    renderWithSwr(<BillableServices />);
    await screen.findByText('Consultation');
    const search = screen.getByRole('searchbox', { name: 'Search services' });

    await user.type(search, 'blood');
    await waitFor(() => expect(readNames()).toEqual(['Laboratory A']));
    await user.clear(search);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Status' }), 'Disabled');
    await waitFor(() => expect(readNames()).toEqual(['Surgery']));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Price' }), 'No price');
    expect(await screen.findByText('Nothing matches the search or the filters.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    await waitFor(() => expect(readNames()).toHaveLength(4));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Price' }), 'No price');
    await waitFor(() => expect(readNames()).toEqual(['Ultrasound']));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Price' }), 'Any');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Type' }), 'Visits');
    await waitFor(() => expect(readNames()).toEqual(['ConsultationGeneral']));
  });

  it('opens the form to add a service or to change one', async () => {
    const user = userEvent.setup();
    startBillingServer();
    renderWithSwr(<BillableServices />);

    await user.click(await screen.findByRole('button', { name: 'Surgery' }));
    expect(launchWorkspace2).toHaveBeenLastCalledWith('billable-service-form', { serviceUuid: 'surgery' });
    await user.click(screen.getByRole('button', { name: 'Add service' }));
    expect(launchWorkspace2).toHaveBeenLastCalledWith('billable-service-form', {});
  });

  it('says that there are no services yet, and still lets add the first one', async () => {
    startBillingServer({ services: [] });
    renderWithSwr(<BillableServices />);

    expect(await screen.findByText('No services have been added yet.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add service' })).toBeEnabled();
  });

  describe('for whoever only consults them', () => {
    beforeEach(() => {
      vi.mocked(UserHasAccess).mockImplementation(({ fallback }) => <>{fallback}</>);
    });
    afterEach(() => {
      vi.mocked(UserHasAccess).mockImplementation(({ children }) => <>{children}</>);
    });

    it('shows the services without the way to change them', async () => {
      startBillingServer();
      renderWithSwr(<BillableServices />);

      const table = await screen.findByRole('table', { name: 'Services' });
      expect(await within(table).findByText('Surgery')).toBeInTheDocument();
      expect(within(table).queryByRole('button')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Add service' })).not.toBeInTheDocument();
    });
  });
});
