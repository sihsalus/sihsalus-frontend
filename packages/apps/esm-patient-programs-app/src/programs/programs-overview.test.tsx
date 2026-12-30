import { getDefaultsFromConfigSchema, useConfig, userHasAccess } from '@openmrs/esm-framework';
import { launchPatientWorkspace } from '@openmrs/esm-patient-common-lib';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  mockCareProgramsResponse,
  mockEnrolledInAllProgramsResponse,
  mockEnrolledProgramsResponse,
  mockPatient,
  renderWithSwr,
  waitForLoadingToFinish,
} from 'test-utils';
import { type ConfigObject, configSchema } from '../config-schema';
import { usePrograms } from './programs.resource';
import ProgramsOverview from './programs-overview.component';

const mockLaunchPatientWorkspace = vi.mocked(launchPatientWorkspace);
const mockUseConfig = vi.mocked(useConfig<ConfigObject>);
const mockUsePrograms = vi.mocked(usePrograms);

vi.mock('@openmrs/esm-patient-common-lib', async () => {
  const originalModule = await vi.importActual('@openmrs/esm-patient-common-lib');

  return {
    ...originalModule,
    launchPatientWorkspace: vi.fn(),
  };
});

vi.mock('./programs.resource', async () => {
  const originalModule = await vi.importActual('./programs.resource');

  return {
    ...originalModule,
    usePrograms: vi.fn(),
  };
});

const testProps = {
  basePath: `/patient/${mockPatient.id}/chart`,
  patientUuid: mockPatient.id,
};

const mockProgramsState = ({
  enrollments = [],
  availablePrograms = mockCareProgramsResponse,
  eligiblePrograms = mockCareProgramsResponse,
  error = null,
} = {}) => {
  mockUsePrograms.mockReturnValue({
    enrollments,
    error,
    isLoading: false,
    isValidating: false,
    activeEnrollments: enrollments.filter((enrollment) => !enrollment.dateCompleted),
    availablePrograms,
    eligiblePrograms,
  });
};

describe('ProgramsOverview', () => {
  beforeEach(() => {
    globalThis.spaBase = '/openmrs/spa';
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
      programNavigationTargets: [
        {
          programUuid: mockEnrolledProgramsResponse[0].program.uuid,
          chartPath: 'well-child-care-dashboard',
        },
      ],
    });
  });

  it.each([{ enrollments: [] }, { enrollments: mockEnrolledProgramsResponse }])(
    'does not offer enrollment to a read-only user',
    ({ enrollments }) => {
      vi.mocked(userHasAccess).mockReturnValue(false);
      mockProgramsState({ enrollments });
      renderWithSwr(<ProgramsOverview {...testProps} />);
      expect(screen.queryByRole('button', { name: /record|add/i })).not.toBeInTheDocument();
    },
  );

  it('honors the configured add-button restriction even in the empty state', () => {
    mockUseConfig.mockReturnValue({ ...getDefaultsFromConfigSchema(configSchema), hideAddProgramButton: true });
    mockProgramsState({ enrollments: [] });
    renderWithSwr(<ProgramsOverview {...testProps} />);
    expect(screen.queryByRole('button', { name: /record/i })).not.toBeInTheDocument();
  });

  it.each([
    [null, 'cred-dashboard'],
    ['2026-10-01', 'well-child-care-dashboard'],
  ])('routes the enrollment row according to its completion date (%s)', async (dateCompleted, chartPath) => {
    const enrollment = { ...mockEnrolledProgramsResponse[0], dateCompleted };
    mockUseConfig.mockReturnValue({
      ...getDefaultsFromConfigSchema(configSchema),
      programNavigationTargets: [
        {
          programUuid: enrollment.program.uuid,
          chartPath: 'cred-dashboard',
          historicalChartPath: 'well-child-care-dashboard',
        },
      ],
    });
    mockProgramsState({ enrollments: [enrollment] });

    renderWithSwr(<ProgramsOverview {...testProps} />);
    await waitForLoadingToFinish();

    const row = screen.getByRole('row', { name: /HIV Care and Treatment/i });
    expect(within(row).getByRole('link', { name: /go to/i })).toHaveAttribute(
      'href',
      `/openmrs/spa/patient/${mockPatient.id}/chart/${chartPath}`,
    );
  });

  it('renders an empty state view when the patient is not enrolled into any programs', async () => {
    mockProgramsState({ enrollments: [] });

    renderWithSwr(<ProgramsOverview {...testProps} />);

    await waitForLoadingToFinish();

    expect(screen.getByText(/Care Programs/i)).toBeInTheDocument();
    expect(screen.getByText(/There are no program enrollments to display for this patient/i)).toBeInTheDocument();
    expect(screen.getByText(/Record program enrollments/i)).toBeInTheDocument();
  });

  it('renders an error state view if there is a problem fetching program enrollments', async () => {
    const error = {
      message: 'You are not logged in',
      response: {
        status: 401,
        statusText: 'Unauthorized',
      },
    };
    mockProgramsState({ error, availablePrograms: [] });

    renderWithSwr(<ProgramsOverview {...testProps} />);

    await waitForLoadingToFinish();

    expect(screen.getByText(/Care Programs/i)).toBeInTheDocument();
    expect(screen.getByText(/there was a problem displaying this information/i)).toBeInTheDocument();
  });

  it("renders a tabular overview of the patient's program enrollments when available", async () => {
    const user = userEvent.setup();

    mockProgramsState({ enrollments: mockEnrolledProgramsResponse });

    renderWithSwr(<ProgramsOverview {...testProps} />);

    await waitForLoadingToFinish();

    expect(screen.getByText(/Care Programs/i)).toBeInTheDocument();
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: /program name/i })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: /date enrolled/i })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: /go to/i })).toBeInTheDocument();

    const addButton = screen.getByRole('button', { name: /add/i });
    const previousPageButton = screen.getByRole('button', {
      name: /previous page/i,
    });
    const nextPageButton = screen.getByRole('button', { name: /next page/i });

    expect(addButton).toBeInTheDocument();
    expect(nextPageButton).toBeInTheDocument();
    expect(nextPageButton).toBeDisabled();
    expect(previousPageButton).toBeInTheDocument();
    expect(previousPageButton).toBeDisabled();
    const row = screen.getByRole('row', { name: /HIV Care and Treatment/i });
    expect(row).toBeInTheDocument();
    expect(within(row).getByRole('link', { name: /go to/i })).toHaveAttribute(
      'href',
      `/openmrs/spa/patient/${mockPatient.id}/chart/well-child-care-dashboard`,
    );
    const actionMenuButton = within(row).getByRole('button', {
      name: 'Edit or delete program',
    });
    expect(actionMenuButton).toBeInTheDocument();

    expect(addButton).toBeEnabled();
    await user.click(addButton);

    expect(mockLaunchPatientWorkspace).toHaveBeenCalledWith('programs-form-workspace');

    await user.click(actionMenuButton);
    await user.click(screen.getByText('Edit'));

    expect(mockLaunchPatientWorkspace).toHaveBeenCalledWith('programs-form-workspace', {
      programEnrollmentId: mockEnrolledProgramsResponse[0].uuid,
      workspaceTitle: 'Edit program enrollment',
    });
  });

  it('renders a notification if the patient is already enrolled in all available programs', async () => {
    mockProgramsState({
      enrollments: mockEnrolledInAllProgramsResponse,
      availablePrograms: mockCareProgramsResponse,
      eligiblePrograms: [],
    });

    renderWithSwr(<ProgramsOverview {...testProps} />);

    await waitForLoadingToFinish();

    expect(screen.getByRole('row', { name: /hiv care and treatment/i })).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /hiv differentiated care/i })).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /oncology screening and diagnosis/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /add/i })).toBeDisabled();
    expect(screen.getByText(/no eligible programs available/i)).toBeInTheDocument();
    expect(screen.getByText(/there are no more programs left to enroll this patient in/i)).toBeInTheDocument();
  });
});

beforeEach(() => {
  vi.mocked(userHasAccess).mockReturnValue(true);
});
