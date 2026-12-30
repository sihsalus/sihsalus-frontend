import {
  type FetchResponse,
  getDefaultsFromConfigSchema,
  launchWorkspace2,
  openmrsFetch,
  useConfig,
  userHasAccess,
} from '@openmrs/esm-framework';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mockPatient, mockProceduresResponse, renderWithSwr, waitForLoadingToFinish } from 'test-utils';
import { describe, expect, it, vi } from 'vitest';
import { type ConfigObject, configSchema } from '../../config-schema';
import { useMutatePatientProcedures } from '../../procedures.resource';
import ProceduresDetailedSummary from './procedures-detailed-summary.component';

vi.mock('../action-menu/procedures-action-menu.component', () => ({
  ProceduresActionMenu: vi.fn().mockReturnValue(null),
}));

const mockUseConfig = vi.mocked(useConfig<ConfigObject>);
const mockOpenmrsFetch = vi.mocked(openmrsFetch);
const mockLaunchWorkspace2 = vi.mocked(launchWorkspace2);
const mockUserHasAccess = vi.mocked(userHasAccess);
const mockFhirPatient = mockPatient as unknown as fhir.Patient;

mockUseConfig.mockReturnValue({
  ...getDefaultsFromConfigSchema(configSchema),
  detailedViewPageSize: 20,
});

beforeEach(() => {
  vi.clearAllMocks();
  mockUserHasAccess.mockReturnValue(true);
});

describe('ProceduresDetailedSummary', () => {
  it('renders an empty state view if procedures data is unavailable', async () => {
    mockOpenmrsFetch.mockResolvedValueOnce({ data: { results: [] } } as FetchResponse);

    renderWithSwr(<ProceduresDetailedSummary patient={mockFhirPatient} />);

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

    renderWithSwr(<ProceduresDetailedSummary patient={mockFhirPatient} />);

    await waitForLoadingToFinish();

    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByText('Error State')).toBeInTheDocument();
  });

  it("renders a detailed summary of all the patient's procedures without pagination", async () => {
    mockOpenmrsFetch.mockResolvedValueOnce({ data: mockProceduresResponse } as FetchResponse);

    renderWithSwr(<ProceduresDetailedSummary patient={mockFhirPatient} />);

    await waitForLoadingToFinish();

    expect(screen.getByRole('heading', { name: /procedures/i })).toBeInTheDocument();

    const expectedColumnHeaders = ['Procedure', 'Procedure type', 'Body site', 'Start date', 'End date', 'Status'];
    expectedColumnHeaders.forEach((header) => {
      expect(screen.getByRole('button', { name: header })).toBeInTheDocument();
    });

    // All 6 procedures should be displayed
    const expectedTableRows = [/appendectomy/i, /colonoscopy/i, /blood draw/i, /chest x-ray/i, /ecg/i, /mri brain/i];
    expectedTableRows.forEach((row) => {
      expect(screen.getByRole('row', { name: row })).toBeInTheDocument();
    });

    // Header row + 6 data rows + 6 collapsed expanded rows (CSS not loaded in Jest) = 13
    expect(screen.getAllByRole('row').length).toEqual(13);
    expect(screen.getByRole('button', { name: /next page/i })).toBeDisabled();
  });

  it('renders duration and notes in the expanded row', async () => {
    const user = userEvent.setup();

    mockOpenmrsFetch.mockResolvedValueOnce({ data: mockProceduresResponse } as FetchResponse);

    renderWithSwr(<ProceduresDetailedSummary patient={mockFhirPatient} />);

    await waitForLoadingToFinish();

    const expandButtons = screen.getAllByRole('button', { name: /expand current row/i });
    await user.click(expandButtons[0]);

    expect(screen.getByText(/45 Minutes/i)).toBeInTheDocument();
    expect(screen.getByText(/Procedure went well/i)).toBeInTheDocument();
  });

  it('renders incomplete procedure records without crashing', async () => {
    mockOpenmrsFetch.mockResolvedValueOnce({
      data: {
        results: [
          {
            uuid: 'proc-incomplete-1',
            procedureNonCoded: 'Custom procedure',
            voided: false,
          },
        ],
        links: [],
        totalCount: 1,
      },
    } as FetchResponse);

    renderWithSwr(<ProceduresDetailedSummary patient={mockFhirPatient} />);

    await waitForLoadingToFinish();

    const row = screen.getByRole('row', { name: /custom procedure/i });
    expect(row).toBeInTheDocument();
    expect(within(row).getAllByText('--').length).toBeGreaterThanOrEqual(4);
  });

  it('renders an "Add" button that launches the procedures form workspace', async () => {
    const user = userEvent.setup();

    mockOpenmrsFetch.mockResolvedValueOnce({ data: mockProceduresResponse } as FetchResponse);

    renderWithSwr(<ProceduresDetailedSummary patient={mockFhirPatient} />);

    await waitForLoadingToFinish();

    const addButton = screen.getByRole('button', { name: /add/i });
    expect(addButton).toBeInTheDocument();

    await user.click(addButton);
    expect(mockLaunchWorkspace2).toHaveBeenCalledWith('procedures-form-workspace', { formContext: 'creating' });
  });
});

it('restarts detailed pagination on the first request after the patient changes', async () => {
  mockUseConfig.mockReturnValue({ ...getDefaultsFromConfigSchema(configSchema), detailedViewPageSize: 5 });
  mockOpenmrsFetch.mockImplementation(async (url) => {
    const start = Number(new URL(url, 'https://example.test').searchParams.get('startIndex'));
    return {
      data: { results: mockProceduresResponse.results.slice(start, start + 5), totalCount: 6, links: [] },
    } as FetchResponse;
  });
  const view = renderWithSwr(<ProceduresDetailedSummary patient={mockFhirPatient} />);
  await waitForLoadingToFinish();
  await userEvent.click(screen.getByRole('button', { name: /next page/i }));
  await screen.findByRole('row', { name: /mri brain/i });
  view.rerender(<ProceduresDetailedSummary patient={{ ...mockFhirPatient, id: 'other-patient' }} />);
  await waitFor(() =>
    expect(mockOpenmrsFetch.mock.calls.filter(([url]) => url.includes('patient=other-patient'))[0]?.[0]).toContain(
      'startIndex=0',
    ),
  );
});

describe('procedure history longer than one page', () => {
  const procedureOn = (display: string, startDateTime: string) => ({
    ...mockProceduresResponse.results[0],
    uuid: display,
    display,
    startDateTime,
    endDateTime: null,
  });
  const newest = procedureOn('Synthetic newest', '2022-01-10T15:00:00.000+0000');
  const middle = procedureOn('Synthetic middle', '2021-12-05T15:00:00.000+0000');
  const oldest = procedureOn('Synthetic oldest', '2020-03-20T15:00:00.000+0000');
  const visibleProcedures = () => screen.getAllByText(/^synthetic /i).map((cell) => cell.textContent);
  let history: Array<ReturnType<typeof procedureOn>>;

  beforeEach(() => {
    history = [newest, middle, oldest];
    mockUseConfig.mockReturnValue({ ...getDefaultsFromConfigSchema(configSchema), detailedViewPageSize: 2 });
    mockOpenmrsFetch.mockImplementation(async (url) => {
      const params = new URL(url, 'https://example.test').searchParams;
      const start = Number(params.get('startIndex'));
      return {
        data: {
          results: history.slice(start, start + Number(params.get('limit'))),
          links: [],
          totalCount: history.length,
        },
      } as FetchResponse;
    });
  });

  it('sorts the whole history by date, not the visible page by its text', async () => {
    const user = userEvent.setup();
    renderWithSwr(<ProceduresDetailedSummary patient={mockFhirPatient} />);
    await waitForLoadingToFinish();
    expect(visibleProcedures()).toEqual(['Synthetic newest', 'Synthetic middle']);

    await user.click(screen.getByRole('button', { name: 'Start date' }));

    expect(visibleProcedures()).toEqual(['Synthetic oldest', 'Synthetic middle']);
  });

  it('shows the remaining procedures after the only one on the last page is voided', async () => {
    const user = userEvent.setup();
    const RefreshHistory = () => {
      const refresh = useMutatePatientProcedures(mockPatient.id);
      return (
        <button type="button" onClick={() => refresh()}>
          Refresh history
        </button>
      );
    };
    renderWithSwr(
      <>
        <ProceduresDetailedSummary patient={mockFhirPatient} />
        <RefreshHistory />
      </>,
    );
    await waitForLoadingToFinish();
    await user.click(screen.getByRole('button', { name: /next page/i }));
    await waitFor(() => expect(visibleProcedures()).toEqual(['Synthetic oldest']));

    history = [newest, middle];
    await user.click(screen.getByRole('button', { name: 'Refresh history' }));

    await waitFor(() => expect(visibleProcedures()).toEqual(['Synthetic newest', 'Synthetic middle']));
  });
});
