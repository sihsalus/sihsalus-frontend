import {
  getDefaultsFromConfigSchema,
  openmrsFetch,
  useConfig,
  useFhirFetchAll,
  useOpenmrsFetchAll,
  userHasAccess,
  useSession,
} from '@openmrs/esm-framework';
import { screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  mockImmunizationData,
  mockPatient,
  patientChartBasePath,
  renderWithSwr,
  waitForLoadingToFinish,
} from 'test-utils';
import type { Mock } from 'vitest';
import { configSchema, type ImmunizationConfigObject } from '../config-schema';
import { immunizationEditPrivilege, immunizationPrivilege } from '../constants';
import ImmunizationsOverview from './immunizations-overview.component';

const testProps = {
  basePath: patientChartBasePath,
  patient: mockPatient as unknown as fhir4.Patient,
  patientUuid: mockPatient.id,
};

const mockUseFhirFetchAll = useFhirFetchAll as Mock;
const mockOpenmrsFetch = vi.mocked(openmrsFetch);
const mockUseOpenmrsFetchAll = useOpenmrsFetchAll as Mock;
const mockUseConfig = vi.mocked(useConfig<ImmunizationConfigObject>);
const mockUseSession = vi.mocked(useSession);
const mockUserHasAccess = vi.mocked(userHasAccess);
const immunizationConfig = getDefaultsFromConfigSchema(configSchema) as ImmunizationConfigObject;

const sessionWithEditPrivilege = {
  authenticated: true,
  user: {
    privileges: [{ display: immunizationPrivilege }, { display: immunizationEditPrivilege }],
  },
} as unknown as ReturnType<typeof useSession>;

const sessionWithoutPrivileges = {
  authenticated: true,
  user: { privileges: [] },
} as unknown as ReturnType<typeof useSession>;

describe('ImmunizationOverview', () => {
  beforeEach(() => {
    mockUseSession.mockReturnValue(sessionWithEditPrivilege);
    mockUserHasAccess.mockReturnValue(true);
    mockUseConfig.mockReturnValue(immunizationConfig);
    mockUseOpenmrsFetchAll.mockReturnValue({
      data: [],
      error: null,
      isLoading: false,
      isValidating: false,
      mutate: vi.fn(),
    });
  });

  it('renders an empty state view of immunizations data is unavailable', async () => {
    mockUseFhirFetchAll.mockReturnValue({ data: [] });

    renderWithSwr(<ImmunizationsOverview {...testProps} />);

    await waitForLoadingToFinish();

    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /immunizations/i })).toBeInTheDocument();
    expect(screen.getByTitle(/Empty data illustration/i)).toBeInTheDocument();
    expect(screen.getByText(/There are no immunizations to display for this patient/i)).toBeInTheDocument();
    expect(screen.getByText(/Record immunizations/i)).toBeInTheDocument();
  });

  it('renders an error state view if there is a problem fetching immunization data', async () => {
    const error = {
      message: 'You are not logged in',
      response: {
        status: 401,
        statusText: 'Unauthorized',
      },
    };

    mockUseFhirFetchAll.mockReturnValue({
      data: null,
      error,
      isLoading: false,
      isValidating: false,
      mutate: vi.fn(),
    });

    renderWithSwr(<ImmunizationsOverview {...testProps} />);

    await waitForLoadingToFinish();

    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /immunizations/i })).toBeInTheDocument();
    expect(screen.queryByText(/Error 401: Unauthorized/i)).not.toBeInTheDocument();
    expect(screen.getByText(/there was a problem displaying this information/i)).toBeInTheDocument();
  });

  it('renders a tabular overview of recently administered immunizations if available', async () => {
    mockUseFhirFetchAll.mockReturnValue({ data: mockImmunizationData });

    renderWithSwr(<ImmunizationsOverview {...testProps} />);

    await waitForLoadingToFinish();

    expect(screen.getByRole('heading', { name: /immunizations/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /add/i })).toBeInTheDocument();

    const expectedColumnHeaders = [/recent vaccination/, /vaccination date/];
    expectedColumnHeaders.forEach((header) => {
      expect(screen.getByRole('columnheader', { name: new RegExp(header, 'i') })).toBeInTheDocument();
    });

    const expectedTableRows = [/rotavirus sept 2018/, /polio nov 2018/, /influenza may 2018/];
    expectedTableRows.forEach((row) => {
      expect(screen.getByRole('row', { name: new RegExp(row, 'i') })).toBeInTheDocument();
    });

    expect(screen.getAllByRole('row').length).toEqual(4);
    expect(screen.getByText(/1–3 of 3 items/i)).toBeInTheDocument();
  });

  it.each([
    ['missing', undefined],
    ['unrecognized', 'unknown'],
    ['not administered', 'not-done'],
  ])('keeps a record with %s status visible without an applied vaccination date', async (_label, status) => {
    mockUseFhirFetchAll.mockReturnValue({
      data: [{ ...mockImmunizationData[0], status }],
    });

    renderWithSwr(<ImmunizationsOverview {...testProps} />);

    await waitForLoadingToFinish();

    const vaccineRow = screen.getByRole('row', { name: /rotavirus/i });
    expect(within(vaccineRow).getByRole('cell', { name: '--' })).toBeInTheDocument();
    expect(within(vaccineRow).queryByText(/sept 2018/i)).not.toBeInTheDocument();
    expect(screen.getAllByRole('row')).toHaveLength(2);
    expect(screen.queryByTitle(/empty data illustration/i)).not.toBeInTheDocument();
  });

  it('uses the previous completed dose when newer records are unverified or not administered', async () => {
    const completedDose = mockImmunizationData[0];
    mockUseFhirFetchAll.mockReturnValue({
      data: [
        completedDose,
        {
          ...completedDose,
          id: 'missing-status-dose',
          status: undefined,
          occurrenceDateTime: '2019-01-15T00:00:00.000Z',
        },
        {
          ...completedDose,
          id: 'unrecognized-status-dose',
          status: 'unknown',
          occurrenceDateTime: '2020-02-15T00:00:00.000Z',
        },
        {
          ...completedDose,
          id: 'not-administered-dose',
          status: 'not-done',
          occurrenceDateTime: '2021-03-15T00:00:00.000Z',
        },
      ],
    });

    renderWithSwr(<ImmunizationsOverview {...testProps} />);

    await waitForLoadingToFinish();

    const vaccineRow = screen.getByRole('row', { name: /rotavirus sept 2018/i });
    expect(within(vaccineRow).queryByText(/2019|2020|2021/)).not.toBeInTheDocument();
    expect(screen.getAllByRole('row')).toHaveLength(2);
  });

  it('falls back to AMPATH encounter immunizations when FHIR2 Immunization is not implemented', async () => {
    const {
      ampathFormPersistence: { concepts },
    } = immunizationConfig;

    mockUseFhirFetchAll.mockReturnValue({
      data: null,
      error: {
        message: '501 Not Implemented',
        response: {
          status: 501,
          statusText: 'Not Implemented',
        },
      },
      isLoading: false,
      isValidating: false,
      mutate: vi.fn(),
    });
    mockUseOpenmrsFetchAll.mockReturnValue({
      data: [
        {
          uuid: 'ampath-immunization-encounter',
          encounterDatetime: '2024-01-03T00:00:00.000Z',
          visit: { uuid: 'visit-uuid' },
          obs: [
            {
              concept: { uuid: concepts.vaccineUuid },
              value: {
                uuid: '783AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
                display: 'Polio vaccination, oral',
              },
            },
            { concept: { uuid: concepts.vaccinationDate }, value: '2024-01-03T00:00:00.000Z' },
            { concept: { uuid: concepts.doseNumber }, value: 1 },
            { concept: { uuid: concepts.status }, value: 'completed' },
            { concept: { uuid: concepts.programContext }, value: 'routine' },
          ],
        },
      ],
      error: null,
      isLoading: false,
      isValidating: false,
      mutate: vi.fn(),
    });

    renderWithSwr(<ImmunizationsOverview {...testProps} />);

    await waitForLoadingToFinish();

    expect(screen.queryByText(/Error 501/i)).not.toBeInTheDocument();
    expect(screen.getByRole('row', { name: /Polio vaccination, oral/i })).toBeInTheDocument();
  });

  it('repairs the vaccination encounter named by the FHIR2 provider role diagnostics', async () => {
    const user = userEvent.setup();
    const encounterUuid = '0d1c9f3a-5a42-4a33-9c6e-1b2f6d8c9e01';
    const mutate = vi.fn();
    mockUseSession.mockReturnValue({
      ...sessionWithEditPrivilege,
      currentProvider: { uuid: 'provider-uuid' },
    } as unknown as ReturnType<typeof useSession>);
    mockUseFhirFetchAll.mockReturnValue({
      data: null,
      error: {
        status: 400,
        responseBody: {
          resourceType: 'OperationOutcome',
          issue: [
            {
              diagnostics: `The Immunization resource is required to be attached to an OpenMRS encounter involving a single encounter provider with the role 'Unknown'. This is not the case for immunization 'obs-uuid' attached to encounter '${encounterUuid}'.`,
            },
          ],
        },
      },
      isLoading: false,
      isValidating: false,
      mutate,
    });
    mockOpenmrsFetch.mockResolvedValue({ data: {} } as Awaited<ReturnType<typeof openmrsFetch>>);

    renderWithSwr(<ImmunizationsOverview {...testProps} />);

    await waitForLoadingToFinish();

    expect(screen.getByText(/a vaccination encounter lacks the provider role/i)).toBeInTheDocument();
    expect(screen.queryByText(/obs-uuid/i)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /repair/i }));

    await waitFor(() =>
      expect(mockOpenmrsFetch).toHaveBeenCalledWith(
        `/ws/rest/v1/encounter/${encounterUuid}/encounterprovider`,
        expect.objectContaining({
          method: 'POST',
          body: { provider: 'provider-uuid', encounterRole: immunizationConfig.unknownEncounterRoleUuid },
        }),
      ),
    );
    await waitFor(() => expect(mutate).toHaveBeenCalled());
  });

  it('does not offer to record immunizations when the user lacks the edit privilege', async () => {
    mockUseSession.mockReturnValue(sessionWithoutPrivileges);
    mockUserHasAccess.mockReturnValue(false);
    mockUseFhirFetchAll.mockReturnValue({ data: [] });

    renderWithSwr(<ImmunizationsOverview {...testProps} />);

    await waitForLoadingToFinish();

    expect(screen.getByRole('heading', { name: /immunizations/i })).toBeInTheDocument();
    expect(screen.queryByText(/Record immunizations/i)).not.toBeInTheDocument();
  });
});
