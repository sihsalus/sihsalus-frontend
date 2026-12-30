import {
  type FetchResponse,
  getDefaultsFromConfigSchema,
  launchWorkspace2,
  openmrsFetch,
  useConfig,
  userHasAccess,
} from '@openmrs/esm-framework';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mockPatient, mockProceduresResponse, renderWithSwr, waitForLoadingToFinish } from 'test-utils';
import { describe, expect, it, vi } from 'vitest';
import { type ConfigObject, configSchema } from '../../config-schema';
import ProceduresOverview from './procedures-overview.component';

const mockUseConfig = vi.mocked(useConfig<ConfigObject>);
const mockOpenmrsFetch = vi.mocked(openmrsFetch);
const mockLaunchWorkspace2 = vi.mocked(launchWorkspace2);
const mockUserHasAccess = vi.mocked(userHasAccess);

mockUseConfig.mockReturnValue({
  ...getDefaultsFromConfigSchema(configSchema),
  overviewPageSize: 5,
});

beforeEach(() => {
  vi.clearAllMocks();
  mockUserHasAccess.mockReturnValue(true);
});

describe('ProceduresOverview', () => {
  it('renders an empty state view if procedures data is unavailable', async () => {
    mockOpenmrsFetch.mockResolvedValueOnce({ data: { results: [] } } as FetchResponse);

    renderWithSwr(<ProceduresOverview patientUuid={mockPatient.id} />);

    await waitForLoadingToFinish();

    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /procedures/i })).toBeInTheDocument();
    expect(screen.getByTestId('empty-card-illustration')).toBeInTheDocument();
    expect(screen.getByText(/There are no procedures to display/i)).toBeInTheDocument();
  });

  it('renders an error state view if there is a problem fetching procedures', async () => {
    const error = {
      message: 'You are not logged in',
      response: {
        status: 401,
        statusText: 'Unauthorized',
      },
    };

    mockOpenmrsFetch.mockRejectedValueOnce(error);

    renderWithSwr(<ProceduresOverview patientUuid={mockPatient.id} />);

    await waitForLoadingToFinish();

    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByText('Error State')).toBeInTheDocument();
  });

  it("renders a paginated overview of the patient's procedures", async () => {
    const user = userEvent.setup();

    // Page 1: first 5 results, totalCount tells the component there are 6 total
    mockOpenmrsFetch.mockResolvedValueOnce({
      data: { results: mockProceduresResponse.results.slice(0, 5), links: [], totalCount: 6 },
    } as FetchResponse);

    // Page 2: last 1 result
    mockOpenmrsFetch.mockResolvedValueOnce({
      data: { results: mockProceduresResponse.results.slice(5), links: [], totalCount: 6 },
    } as FetchResponse);

    renderWithSwr(<ProceduresOverview patientUuid={mockPatient.id} />);

    await waitForLoadingToFinish();

    expect(screen.getByRole('heading', { name: /procedures/i })).toBeInTheDocument();

    const expectedColumnHeaders = [/^procedure$/i, /^date$/i];
    expectedColumnHeaders.forEach((header) => {
      expect(screen.getByRole('columnheader', { name: header })).toBeInTheDocument();
    });

    // First page: 5 rows visible
    const firstPageRows = [/appendectomy/i, /colonoscopy/i, /blood draw/i, /chest x-ray/i, /ecg/i];
    firstPageRows.forEach((row) => {
      expect(screen.getByRole('row', { name: row })).toBeInTheDocument();
    });

    // Header row + 5 data rows = 6
    expect(screen.getAllByRole('row').length).toEqual(6);
    expect(screen.getByText(/5 \/ 6 items/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /see all/i })).toHaveAttribute(
      'href',
      expect.stringContaining('/chart/procedures'),
    );

    const nextPageButton = screen.getByRole('button', { name: /next page/i });
    await user.click(nextPageButton);

    await waitForLoadingToFinish();

    // Second page: 1 row
    expect(screen.getByRole('row', { name: /mri brain/i })).toBeInTheDocument();
    expect(screen.getAllByRole('row').length).toEqual(2); // header + 1 data row
  });

  it('renders an "Add" button that launches the procedures form workspace', async () => {
    const user = userEvent.setup();

    mockOpenmrsFetch.mockResolvedValueOnce({ data: mockProceduresResponse } as FetchResponse);

    renderWithSwr(<ProceduresOverview patientUuid={mockPatient.id} />);

    await waitForLoadingToFinish();

    const addButton = screen.getByRole('button', { name: /add/i });
    expect(addButton).toBeInTheDocument();

    await user.click(addButton);
    expect(mockLaunchWorkspace2).toHaveBeenCalledWith('procedures-form-workspace', { formContext: 'creating' });
  });

  it('displays a non-coded procedure name when procedureCoded is absent', async () => {
    mockOpenmrsFetch.mockResolvedValueOnce({
      data: {
        results: [
          {
            uuid: 'proc-noncoded-1',
            procedureNonCoded: 'Custom procedure',
            startDateTime: '2021-08-01T00:00:00.000+0000',
            voided: false,
          },
        ],
        links: [],
      },
    } as FetchResponse);

    renderWithSwr(<ProceduresOverview patientUuid={mockPatient.id} />);

    await waitForLoadingToFinish();

    expect(screen.getByRole('row', { name: /custom procedure/i })).toBeInTheDocument();
  });

  it.each([
    ['has no list of procedures', {}],
    ['announces a procedure it does not return', { data: { results: [], links: [], totalCount: 1 } }],
  ])('shows an error, not an empty history, when the response %s', async (_case, response) => {
    mockOpenmrsFetch.mockResolvedValueOnce(response as FetchResponse);

    renderWithSwr(<ProceduresOverview patientUuid={mockPatient.id} />);

    expect(await screen.findByText('Error State')).toBeInTheDocument();
    expect(screen.queryByText(/there are no procedures/i)).not.toBeInTheDocument();
  });

  it('tells a procedure that was not done from a completed one', async () => {
    const [completed, other] = mockProceduresResponse.results;
    mockOpenmrsFetch.mockResolvedValueOnce({
      data: {
        results: [completed, { ...other, status: { uuid: 'status-uuid-3', display: 'Not done' } }],
        links: [],
        totalCount: 2,
      },
    } as FetchResponse);

    renderWithSwr(<ProceduresOverview patientUuid={mockPatient.id} />);

    expect(await screen.findByRole('row', { name: /appendectomy.*completed/i })).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /colonoscopy.*not done/i })).toBeInTheDocument();
  });

  it('shows an estimated date in the current year as that year, not as today', async () => {
    const currentYear = String(new Date().getFullYear());
    mockOpenmrsFetch.mockResolvedValueOnce({
      data: {
        results: [
          {
            ...mockProceduresResponse.results[0],
            estimatedStartDate: currentYear,
            startDateTime: `${currentYear}-01-01T00:00:00.000+0000`,
          },
        ],
        links: [],
        totalCount: 1,
      },
    } as FetchResponse);

    renderWithSwr(<ProceduresOverview patientUuid={mockPatient.id} />);

    expect(await screen.findByRole('cell', { name: currentYear })).toBeInTheDocument();
    expect(screen.queryByText(/today/i)).not.toBeInTheDocument();
  });
});

it('starts from the first page when the open patient changes', async () => {
  mockOpenmrsFetch.mockImplementation(async (url) => {
    const params = new URL(url, 'https://example.test').searchParams;
    const start = Number(params.get('startIndex'));
    return {
      data: { results: mockProceduresResponse.results.slice(start, start + 5), totalCount: 6, links: [] },
    } as FetchResponse;
  });
  const view = renderWithSwr(<ProceduresOverview patientUuid={mockPatient.id} />);
  await waitForLoadingToFinish();
  await userEvent.click(screen.getByRole('button', { name: /next page/i }));
  await screen.findByRole('row', { name: /mri brain/i });
  view.rerender(<ProceduresOverview patientUuid="other-patient" />);
  await waitFor(() =>
    expect(mockOpenmrsFetch.mock.calls.filter(([url]) => url.includes('patient=other-patient'))[0]?.[0]).toContain(
      'startIndex=0',
    ),
  );
});
