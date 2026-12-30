import { launchWorkspace2, UserHasAccess } from '@openmrs/esm-framework';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React, { useState } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { renderWithSwr } from 'test-utils';
import { readRows, startBillingServer } from '../../test-utils/billing-server';
import { syntheticBills } from '../../test-utils/bills';
import BillsTable, { firstFilter } from './bills-table.component';

const [partly, unpaid] = syntheticBills;

const List: React.FC = () => {
  const [filter, setFilter] = useState(firstFilter);
  return <BillsTable filter={filter} onFilterChange={setFilter} />;
};

const renderList = () =>
  renderWithSwr(
    <MemoryRouter>
      <List />
    </MemoryRouter>,
  );

const readNames = () => readRows().map(([name]) => name);
const readBalances = () => readRows().map(([, balance]) => balance);

describe('BillsTable', () => {
  it('lists first what remains to be paid of every bill', async () => {
    startBillingServer();
    renderList();

    await waitFor(() =>
      expect(readRows()).toEqual([
        [
          'Juan Noa45678901',
          'PEN 8.00of PEN 18.00',
          'Partly paid',
          'Laboratory A',
          expect.stringMatching(/^0003.*Night cash point$/),
        ],
        [
          'Rosa Quispe - Huanca78901234',
          'PEN 21.50',
          'To be paid',
          'Consultation, Paracetamol',
          expect.stringMatching(/^0002.*Main cash point$/),
        ],
      ]),
    );
    expect(screen.getByRole('link', { name: 'Rosa Quispe - Huanca' })).toHaveAttribute('href', '/patient/rosa/unpaid');
  });

  it('finds them by patient, by state and by cash point', async () => {
    const user = userEvent.setup();
    startBillingServer();
    renderList();

    const search = await screen.findByRole('searchbox', { name: 'Search by name or identifier of the patient' });
    await user.type(search, '4567');
    await waitFor(() => expect(readNames()).toEqual(['Juan Noa45678901']));
    await user.clear(search);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Status' }), 'Paid');
    await waitFor(() => expect(readBalances()).toEqual(['PEN 0.00of PEN 10.00']));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Status' }), 'Any');
    await waitFor(() => expect(readRows()).toHaveLength(3));
    await user.selectOptions(await screen.findByRole('combobox', { name: 'Cash point' }), 'Night cash point');
    await waitFor(() => expect(readNames()).toEqual(['Juan Noa45678901']));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Status' }), 'Paid');
    expect(await screen.findByText('Nothing matches the search or the filters.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    await waitFor(() => expect(readBalances()).toEqual(['PEN 8.00of PEN 18.00', 'PEN 21.50']));
  });

  it('reaches the bills that do not fit in the first page', async () => {
    const user = userEvent.setup();
    startBillingServer({
      bills: Array.from({ length: 12 }, (_, index) => ({
        ...unpaid,
        uuid: `bill-${index}`,
        created: `2026-03-${String(index + 1).padStart(2, '0')}T15:05:00.000+0000`,
        number: `N${index + 1}`,
      })),
    });
    renderList();

    const readNumbers = () => readRows().map((cells) => cells[4].match(/^N\d+/)[0]);
    await waitFor(() => expect(readNumbers()).toHaveLength(10));
    expect(readNumbers()[0]).toMatch(/^N12/);
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    await waitFor(() => expect(readRows()).toHaveLength(2));
  });

  it('starts a bill by looking for its patient', async () => {
    const user = userEvent.setup();
    startBillingServer();
    renderList();

    await user.click(await screen.findByRole('button', { name: 'New bill' }));
    const [workspace, { onPatientSelected, workspaceTitle }] = vi.mocked(launchWorkspace2).mock.lastCall as unknown as [
      string,
      {
        onPatientSelected: (uuid: string, patient: null, launchChild: typeof launchWorkspace2) => void;
        workspaceTitle: string;
      },
    ];
    expect([workspace, workspaceTitle]).toEqual(['billing-patient-search-workspace', 'New bill']);

    const launchChild = vi.fn();
    onPatientSelected('juan', null, launchChild);
    expect(launchChild).toHaveBeenCalledWith('billing-desk-form-workspace', { opensBill: true, patientUuid: 'juan' });
  });

  it('names a bill that was left without services', async () => {
    startBillingServer({ bills: [{ ...unpaid, lines: [] }], cashPoints: [] });
    renderList();

    await waitFor(() =>
      expect(readRows()).toEqual([
        [
          'Rosa Quispe - Huanca78901234',
          'PEN 0.00',
          'Nothing to pay',
          'Without services',
          expect.stringMatching(/^0002/),
        ],
      ]),
    );
    expect(screen.queryByRole('combobox', { name: 'Cash point' })).not.toBeInTheDocument();
  });

  it('says that there is nothing to charge', async () => {
    startBillingServer({ bills: [{ ...partly, status: 'PAID' }] });
    renderList();

    expect(await screen.findByText('There are no bills to be paid.')).toBeInTheDocument();
  });

  describe('for whoever only consults them', () => {
    beforeEach(() => {
      vi.mocked(UserHasAccess).mockImplementation(({ fallback }) => <>{fallback}</>);
    });
    afterEach(() => {
      vi.mocked(UserHasAccess).mockImplementation(({ children }) => <>{children}</>);
    });

    it('does not offer to make one', async () => {
      startBillingServer();
      renderList();

      expect(await screen.findByRole('link', { name: 'Juan Noa' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'New bill' })).not.toBeInTheDocument();
    });
  });
});
