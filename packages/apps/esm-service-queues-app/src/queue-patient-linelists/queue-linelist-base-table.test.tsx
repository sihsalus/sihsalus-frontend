import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mockMappedAppointmentsData, renderWithSwr } from 'test-utils';

import QueuePatientBaseTable from './queue-linelist-base-table.component';

const tableHeaders = [
  {
    id: 0,
    header: 'Name',
    key: 'name',
  },
  {
    id: 1,
    header: 'Return Date',
    key: 'returnDate',
  },
  {
    id: 2,
    header: 'Gender',
    key: 'gender',
  },
  {
    id: 3,
    header: 'Age',
    key: 'age',
  },
  {
    id: 4,
    header: 'Visit Type',
    key: 'visitType',
  },
  {
    id: 5,
    header: 'Phone Number',
    key: 'phoneNumber',
  },
];

const defaultProps = {
  title: 'Scheduled appointments',
  patientData: mockMappedAppointmentsData.data,
  headers: tableHeaders,
  serviceType: '',
  isLoading: false,
};

describe('QueuePatientBaseTable', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders a tabular overview of appointments data when available', async () => {
    const user = userEvent.setup();

    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 2, 15, 14, 8));
    const [first, second] = mockMappedAppointmentsData.data;
    renderQueueBaseTable({
      patientData: [
        { ...first, returnDate: new Date(2026, 2, 15, 14, 8).toISOString() },
        { ...second, returnDate: new Date(2026, 2, 15, 15, 18).toISOString() },
      ],
    });

    expect(screen.getByText(/scheduled appointments/i)).toBeInTheDocument();
    const expectedColumnHeaders = [/name/, /return date/, /gender/, /age/, /visit type/, /phone number/];
    expectedColumnHeaders.forEach((header) => {
      expect(screen.getByRole('columnheader', { name: new RegExp(header, 'i') })).toBeInTheDocument();
    });

    const expectedTableRows = [
      /John Wilson Today, 02:08 PM Male 45 HIV Clinic 0700123456/,
      /Eric Test Ric Today, 03:18 PM Male 32 TB Clinic 0700987654/,
    ];

    expectedTableRows.forEach((row) => {
      expect(screen.getByRole('row', { name: row })).toBeInTheDocument();
    });

    const searchBox = screen.getByRole('searchbox');
    await user.type(searchBox, 'John');

    expect(screen.getByText(/john wilson/i)).toBeInTheDocument();
    expect(screen.queryByText(/eric test ric/i)).not.toBeInTheDocument();

    await user.clear(searchBox);
    await user.type(searchBox, 'gibberish');
    expect(screen.queryByText(/john wilson/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/eric test ric/i)).not.toBeInTheDocument();
  });

  it.each([undefined, null, '', 'invalid'])(
    'shows a placeholder for a missing or invalid queue start (%s)',
    (returnDate) => {
      const [patient] = mockMappedAppointmentsData.data;
      renderQueueBaseTable({ patientData: [{ ...patient, returnDate }] });
      expect(screen.getByRole('row', { name: /John Wilson -- Male 45 HIV Clinic 0700123456/ })).toBeInTheDocument();
    },
  );

  it('filters by name and clears the search when queue entries have no phone or visit type', async () => {
    const user = userEvent.setup();
    const patientData = mockMappedAppointmentsData.data.map((row) => ({
      ...row,
      phoneNumber: undefined,
      visitType: null,
    }));
    renderQueueBaseTable({ patientData });
    const search = screen.getByRole('searchbox');
    await user.type(search, 'wilson');
    expect(screen.getByText(/john wilson/i)).toBeVisible();
    expect(screen.queryByText(/eric test ric/i)).not.toBeInTheDocument();
    await user.clear(search);
    await user.type(search, 'undefined');
    expect(screen.queryByText(/john wilson/i)).not.toBeInTheDocument();
    await user.clear(search);
    expect(screen.getByText(/eric test ric/i)).toBeVisible();
  });

  it('renders an empty state view if data is unavailable', async () => {
    renderQueueBaseTable({ patientData: [] });

    expect(screen.getByText(/scheduled appointments/i)).toBeInTheDocument();
    expect(screen.getByText(/no patients to display/i)).toBeInTheDocument();
  });
});

function renderQueueBaseTable(props = {}) {
  renderWithSwr(<QueuePatientBaseTable {...defaultProps} {...props} />);
}
