import { type FetchResponse, openmrsFetch, UserHasAccess } from '@openmrs/esm-framework';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithSwr } from 'test-utils';
import { type BatchJob } from '../../core/api/types/BatchJob';
import StockReports from './stock-reports.component';

const mockOpenmrsFetch = vi.mocked(openmrsFetch);
const mockUserHasAccess = vi.mocked(UserHasAccess);

const completed = {
  uuid: 'completed-report',
  dateCreated: '2026-12-20T15:00:00.000+0000',
  description: 'Stock status report',
  executionState: 'Processed=120',
  outputArtifactSize: 2048,
  owners: [{ uuid: 'owner', ownerFamilyName: 'Quispe', ownerGivenName: 'Rosa' }],
  parameters: [
    'param.report=STOCK_STATUS_REPORT',
    'param.Location.value=store',
    'param.Location.value.desc=Main Store',
    'param.Location.description=Location',
  ].join('\r\n'),
  startTime: '2026-12-20T15:00:05.000+0000',
  status: 'Completed',
} as unknown as BatchJob;

const running = { uuid: 'running-report', description: 'Expiry forecast', status: 'Running' } as BatchJob;
const failed = {
  uuid: 'failed-report',
  description: 'Transactions',
  exitMessage: 'The place has no transactions',
  status: 'Failed',
} as BatchJob;

const answerWith = (reports: Array<BatchJob>) =>
  mockOpenmrsFetch.mockResolvedValue({
    data: { results: reports, totalCount: reports.length },
  } as FetchResponse);

const countRequests = () => mockOpenmrsFetch.mock.calls.filter(([url]) => url.includes('/batchjob?')).length;

describe('StockReports', () => {
  beforeEach(() => {
    mockUserHasAccess.mockReset();
    answerWith([completed, running, failed]);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('writes the state of each report and what it was asked with', async () => {
    renderWithSwr(<StockReports />);

    // The server keeps the name that it was asked with, which may be the one in English.
    const row = (await screen.findByText('Stock on a date')).closest('tr');
    expect(row).toHaveTextContent('Location: Main Store');
    expect(row).not.toHaveTextContent('STOCK_STATUS_REPORT');
    expect(row).toHaveTextContent('Quispe Rosa');
    expect(row).toHaveTextContent('Completed');
    expect(screen.getByText('Expiry forecast').closest('tr')).toHaveTextContent('In progress');
    expect(screen.getByText('Transactions').closest('tr')).toHaveTextContent('Failed');
  });

  it('only offers the file of the reports that have one', async () => {
    renderWithSwr(<StockReports />);

    expect(await screen.findByRole('link', { name: 'Download: Stock on a date' })).toHaveAttribute(
      'href',
      expect.stringMatching(/\/stockmanagement\/batchjobartifact\?id=completed-report&download=1$/),
    );
    expect(screen.getAllByRole('link')).toHaveLength(1);
  });

  it('tells why a report failed when its row is opened', async () => {
    const user = userEvent.setup();
    renderWithSwr(<StockReports />);

    await user.click(await screen.findByRole('button', { name: 'Details of Transactions' }));

    expect(screen.getByText('The place has no transactions')).toBeInTheDocument();
  });

  it('asks the server for one state', async () => {
    const user = userEvent.setup();
    renderWithSwr(<StockReports />);
    await screen.findByText('Transactions');

    await user.selectOptions(screen.getByRole('combobox', { name: 'Status' }), 'Failed');

    await waitFor(() =>
      expect(mockOpenmrsFetch.mock.lastCall[0]).toMatch(/\/batchjob\?batchJobType=Report&status=Failed&v=default&/),
    );
  });

  it('looks again only while some report is being generated', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    renderWithSwr(<StockReports />);
    await screen.findByText('Expiry forecast');
    expect(countRequests()).toBe(1);

    answerWith([completed, failed]);
    await act(() => vi.advanceTimersByTimeAsync(5_000));
    expect(countRequests()).toBe(2);

    await act(() => vi.advanceTimersByTimeAsync(30_000));
    expect(countRequests()).toBe(2);
  });

  it('explains why the list is empty to whoever has no place', async () => {
    mockOpenmrsFetch.mockImplementation(
      async (url: string) =>
        ({ data: url.endsWith('/session') ? { privileges: [] } : { results: [], totalCount: 0 } }) as FetchResponse,
    );
    renderWithSwr(<StockReports />);

    expect(await screen.findByText('You have no stock places assigned')).toBeInTheDocument();
  });

  it('does not ask for the reports of whoever may not see them', () => {
    mockUserHasAccess.mockImplementation(({ fallback }) => <>{fallback}</>);
    renderWithSwr(<StockReports />);

    expect(mockOpenmrsFetch).not.toHaveBeenCalled();
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
  });
});
