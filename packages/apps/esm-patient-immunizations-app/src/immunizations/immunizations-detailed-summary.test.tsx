import {
  formatDate,
  getDefaultsFromConfigSchema,
  launchWorkspace2,
  parseDate,
  useConfig,
  userHasAccess,
  useSession,
  type VisitReturnType,
} from '@openmrs/esm-framework';
import { usePatientChartStore, useVisitOrOfflineVisit } from '@openmrs/esm-patient-common-lib';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mockCurrentVisit, mockPatient, renderWithSwr, waitForLoadingToFinish } from 'test-utils';
import type { Mock } from 'vitest';
import { configSchema, type ImmunizationConfigObject } from '../config-schema';
import { immunizationEditPrivilege, immunizationPrivilege } from '../constants';
import { useImmunizations } from '../hooks/useImmunizations';
import type { FHIRImmunizationResource } from '../types/fhir-immunization-domain';
import { mapFromAmpathImmunizationEncounters } from './ampath-form-immunization-mapper';
import { mapFromFHIRImmunizationBundle } from './immunization-mapper';
import ImmunizationsDetailedSummary from './immunizations-detailed-summary.component';

vi.mock('../hooks/useImmunizations', async () => ({
  useImmunizations: vi.fn(),
}));

vi.mock('./scheduled-doses.component', () => ({ default: () => <div>Schedule by age</div> }));

vi.mock('@openmrs/esm-patient-common-lib', async () => ({
  ...(await vi.importActual('@openmrs/esm-patient-common-lib')),
  usePatientChartStore: vi.fn(),
  useVisitOrOfflineVisit: vi.fn(),
}));

const mockUseImmunizations = vi.mocked(useImmunizations);
const mockLaunchWorkspace = launchWorkspace2 as Mock;
const mockUseConfig = vi.mocked(useConfig<ImmunizationConfigObject>);
const mockUsePatientChartStore = vi.mocked(usePatientChartStore);
const mockUseVisitOrOfflineVisit = vi.mocked(useVisitOrOfflineVisit);
const mockUseSession = vi.mocked(useSession);
const mockUserHasAccess = vi.mocked(userHasAccess);

const sessionWithEditPrivilege = {
  authenticated: true,
  user: {
    privileges: [{ display: immunizationPrivilege }, { display: immunizationEditPrivilege }],
  },
} as unknown as ReturnType<typeof useSession>;

const sessionWithoutEditPrivilege = {
  authenticated: true,
  user: {
    privileges: [{ display: immunizationPrivilege }],
  },
} as unknown as ReturnType<typeof useSession>;

mockUseSession.mockReturnValue(sessionWithEditPrivilege);

mockUseConfig.mockReturnValue(getDefaultsFromConfigSchema(configSchema));

mockLaunchWorkspace.mockImplementation(vi.fn());

mockUseConfig.mockReturnValue({
  immunizationConceptSet: 'CIEL:984',
  fhirConceptMappings: {
    immunizationResourceConcept: 'CIEL:1421',
  },
  sequenceDefinitions: [
    {
      vaccineConceptUuid: 'polio-uuid',
      sequences: [
        {
          sequenceLabel: 'Primary Series',
          sequenceNumber: 1,
        },
      ],
    },
  ],
} as ImmunizationConfigObject);

const mockImmunizationData = [
  {
    vaccineUuid: 'polio-uuid',
    vaccineName: 'Polio',
    existingDoses: [
      {
        immunizationObsUuid: '1',
        status: 'completed' as const,
        occurrenceDateTime: '2018-11-20T00:00:00.000Z',
        doseNumber: 1,
        note: [],
        visitUuid: 'visit-uuid',
        expirationDate: '2025-11-20T00:00:00.000Z',
        nextDoseDate: '2019-11-20T00:00:00.000Z',
        lotNumber: 'LOT123',
        manufacturer: 'Test Manufacturer',
      },
    ],
  },
];

describe('ImmunizationsDetailedSummary', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseSession.mockReturnValue(sessionWithEditPrivilege);
    mockUserHasAccess.mockReturnValue(true);
    mockUseConfig.mockReturnValue({
      immunizationConceptSet: 'CIEL:984',
      fhirConceptMappings: {
        immunizationResourceConcept: 'CIEL:1421',
      },
      sequenceDefinitions: [
        {
          vaccineConceptUuid: 'polio-uuid',
          sequences: [
            {
              sequenceLabel: 'Primary Series',
              sequenceNumber: 1,
            },
          ],
        },
      ],
    } as ImmunizationConfigObject);
    mockUseVisitOrOfflineVisit.mockReturnValue({ currentVisit: null } as VisitReturnType);
    mockUsePatientChartStore.mockReturnValue({
      patientUuid: 'patient-123',
      patient: null,
      visitContext: null,
      mutateVisitContext: vi.fn(),
      setPatient: vi.fn(),
      setVisitContext: vi.fn(),
    });
  });

  it('shows empty state when no immunizations are recorded', async () => {
    mockUseImmunizations.mockReturnValueOnce({
      data: [],
      isLoading: false,
      error: null,
      isValidating: false,
      mutate: vi.fn(),
      repairableEncounterUuid: null,
      repairEncounterProvider: null,
    });

    renderWithSwr(<ImmunizationsDetailedSummary patientUuid={mockPatient.id} launchStartVisitPrompt={vi.fn()} />);

    await waitForLoadingToFinish();

    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /immunizations/i })).toBeInTheDocument();
    expect(screen.getByTitle(/empty data illustration/i)).toBeInTheDocument();
    expect(screen.getByText(/there are no immunizations to display for this patient/i)).toBeInTheDocument();
    expect(screen.getByText(/record immunizations/i)).toBeInTheDocument();
  });

  it('gives the chart a single element with the schedule and the records', () => {
    mockUseImmunizations.mockReturnValue({
      data: mockImmunizationData,
      isLoading: false,
      error: null,
      isValidating: false,
      mutate: vi.fn(),
      repairableEncounterUuid: null,
      repairEncounterProvider: null,
    });

    const { container } = renderWithSwr(
      <ImmunizationsDetailedSummary patientUuid={mockPatient.id} launchStartVisitPrompt={vi.fn()} />,
    );

    expect(screen.getByText('Schedule by age')).toBeInTheDocument();
    expect(screen.getByText('Polio')).toBeInTheDocument();
    // The chart stretches each element of a widget to the height of all of them.
    expect(container.childElementCount).toBe(1);
  });

  it('shows error message when immunization data cannot be loaded', async () => {
    const error = {
      message: 'You are not logged in',
      response: {
        status: 401,
        statusText: 'Unauthorized',
      },
    };

    mockUseImmunizations.mockReturnValue({
      data: null,
      error,
      isLoading: false,
      isValidating: false,
      mutate: vi.fn(),
      repairableEncounterUuid: null,
      repairEncounterProvider: null,
    });

    renderWithSwr(<ImmunizationsDetailedSummary patientUuid={mockPatient.id} launchStartVisitPrompt={vi.fn()} />);

    await waitForLoadingToFinish();

    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /immunizations/i })).toBeInTheDocument();
    expect(screen.queryByText(/Error 401: Unauthorized/i)).not.toBeInTheDocument();
    expect(screen.getByText(/there was a problem displaying this information/i)).toBeInTheDocument();
  });

  it('offers to repair the vaccination encounter when FHIR2 reports a missing provider role', async () => {
    const user = userEvent.setup();
    const repairEncounterProvider = vi.fn().mockResolvedValue(undefined);
    mockUseImmunizations.mockReturnValue({
      data: [],
      error: { status: 400, message: 'private diagnostics' },
      isLoading: false,
      isValidating: false,
      mutate: vi.fn(),
      repairableEncounterUuid: 'encounter-uuid',
      repairEncounterProvider,
    });

    renderWithSwr(<ImmunizationsDetailedSummary patientUuid={mockPatient.id} launchStartVisitPrompt={vi.fn()} />);

    await waitForLoadingToFinish();

    expect(screen.getByRole('heading', { name: /immunizations/i })).toBeInTheDocument();
    expect(screen.getByText(/a vaccination encounter lacks the provider role/i)).toBeInTheDocument();
    expect(screen.queryByText(/private diagnostics/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/there was a problem displaying this information/i)).not.toBeInTheDocument();
    const repairButton = screen.getByRole('button', { name: /repair/i });
    expect(document.activeElement).not.toBe(repairButton);
    await user.click(repairButton);
    expect(repairEncounterProvider).toHaveBeenCalledTimes(1);
  });

  it('explains the missing provider role without a repair button when the user has no provider', async () => {
    mockUseImmunizations.mockReturnValue({
      data: [],
      error: { status: 400 },
      isLoading: false,
      isValidating: false,
      mutate: vi.fn(),
      repairableEncounterUuid: 'encounter-uuid',
      repairEncounterProvider: null,
    });

    renderWithSwr(<ImmunizationsDetailedSummary patientUuid={mockPatient.id} launchStartVisitPrompt={vi.fn()} />);

    await waitForLoadingToFinish();

    expect(screen.getByText(/a vaccination encounter lacks the provider role/i)).toBeInTheDocument();
    expect(screen.getByText(/your user account has no provider record/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /repair/i })).not.toBeInTheDocument();
  });

  it('shows the latest dose when several doses share the vaccination date', async () => {
    const sameDayDose = (immunizationObsUuid: string, doseNumber: number) => ({
      ...mockImmunizationData[0].existingDoses[0],
      immunizationObsUuid,
      doseNumber,
      occurrenceDateTime: '2026-10-16T00:00:00.000Z',
    });
    mockUseImmunizations.mockReturnValue({
      data: [
        {
          vaccineUuid: 'pentavalente-uuid',
          vaccineName: 'Pentavalente',
          existingDoses: [sameDayDose('d1', 1), sameDayDose('d2', 2), sameDayDose('d3', 3)],
        },
      ],
      isLoading: false,
      error: null,
      isValidating: false,
      mutate: vi.fn(),
      repairableEncounterUuid: null,
      repairEncounterProvider: null,
    });

    renderWithSwr(<ImmunizationsDetailedSummary patientUuid={mockPatient.id} launchStartVisitPrompt={vi.fn()} />);

    await waitForLoadingToFinish();

    expect(screen.getByText(/last dose on .*, Dose 3/i)).toBeInTheDocument();
  });

  it('displays immunization records in a table when data is available', async () => {
    mockUseImmunizations.mockReturnValueOnce({
      data: mockImmunizationData,
      isLoading: false,
      error: null,
      isValidating: false,
      mutate: vi.fn(),
      repairableEncounterUuid: null,
      repairEncounterProvider: null,
    });

    renderWithSwr(<ImmunizationsDetailedSummary patientUuid={mockPatient.id} launchStartVisitPrompt={vi.fn()} />);

    await waitForLoadingToFinish();
    const formattedDate = formatDate(parseDate('2018-11-20T00:00:00.000Z'), {
      mode: 'standard',
      noToday: true,
      time: false,
    });
    expect(screen.getByRole('heading', { name: /immunizations/i })).toBeInTheDocument();
    expect(screen.getByTestId('add-immunizations-button')).toBeInTheDocument();
    expect(screen.getByText(/vaccine/i)).toBeInTheDocument();
    expect(screen.getByText(/recent vaccination/i)).toBeInTheDocument();
    expect(screen.getByText(/polio/i)).toBeInTheDocument();
    expect(screen.getByText(new RegExp(`last dose on ${formattedDate}, Primary Series`, 'i'))).toBeInTheDocument();
  });

  it.each(['unverified', 'not-done', undefined] as const)(
    'keeps the previous completed dose as the latest application when a later record has status %s',
    async (status) => {
      const completedDose = mockImmunizationData[0].existingDoses[0];
      const laterDate = '2024-06-15T00:00:00.000Z';
      mockUseImmunizations.mockReturnValue({
        data: [
          {
            ...mockImmunizationData[0],
            existingDoses: [
              {
                ...completedDose,
                immunizationObsUuid: 'unconfirmed',
                status,
                occurrenceDateTime: laterDate,
                doseNumber: 2,
              },
              completedDose,
            ],
          },
        ],
        isLoading: false,
        error: null,
        isValidating: false,
        mutate: vi.fn(),
        repairableEncounterUuid: null,
        repairEncounterProvider: null,
      });

      renderWithSwr(<ImmunizationsDetailedSummary patientUuid={mockPatient.id} launchStartVisitPrompt={vi.fn()} />);
      await waitForLoadingToFinish();

      const completedDate = formatDate(parseDate(completedDose.occurrenceDateTime), {
        mode: 'standard',
        noToday: true,
        time: false,
      });
      const laterFormattedDate = formatDate(parseDate(laterDate), { mode: 'standard', noToday: true, time: false });
      const summary = screen.getByRole('table', { name: 'immunizations summary' });
      expect(within(summary).getByText(`Last dose on ${completedDate}, Primary Series`)).toBeInTheDocument();
      expect(
        within(summary).queryByText(new RegExp(`Last dose on ${laterFormattedDate}`, 'i')),
      ).not.toBeInTheDocument();
    },
  );

  it.each(['unverified', 'not-done', undefined] as const)(
    'keeps a record with status %s accessible without presenting a confirmed application',
    async (status) => {
      const user = userEvent.setup();
      mockUseImmunizations.mockReturnValue({
        data: [
          {
            ...mockImmunizationData[0],
            existingDoses: [{ ...mockImmunizationData[0].existingDoses[0], status }],
          },
        ],
        isLoading: false,
        error: null,
        isValidating: false,
        mutate: vi.fn(),
        repairableEncounterUuid: null,
        repairEncounterProvider: null,
      });

      renderWithSwr(<ImmunizationsDetailedSummary patientUuid={mockPatient.id} launchStartVisitPrompt={vi.fn()} />);
      await waitForLoadingToFinish();

      const summary = screen.getByRole('table', { name: 'immunizations summary' });
      expect(within(summary).getByText('Polio')).toBeInTheDocument();
      expect(within(summary).queryByText(/Last dose on/i)).not.toBeInTheDocument();
      const vaccineRow = within(summary).getByRole('row', { name: /Polio/ });
      await user.click(within(vaccineRow).getByRole('button', { expanded: false }));

      const history = screen.getByRole('table', { name: 'immunization dose sequence' });
      expect(
        within(history).getByText(
          status === 'not-done' ? /not administered|no aplicada/i : /unverified|sin verificar/i,
        ),
      ).toBeInTheDocument();
      expect(within(history).queryByText(/^administered$|^aplicada$/i)).not.toBeInTheDocument();
      expect(within(history).getByRole('button', { name: /edit/i })).toBeInTheDocument();
    },
  );

  it.each(['fhir', 'ampath-form'] as const)(
    'shows the highest recorded dose for matching dates from %s, independently of response order',
    async (source) => {
      const date = '2026-10-16T00:00:00.000Z';
      const doseNumbers = [1, 3, 2];
      const fullConfig = getDefaultsFromConfigSchema(configSchema) as ImmunizationConfigObject;
      const concepts = fullConfig.ampathFormPersistence.concepts;
      const data =
        source === 'fhir'
          ? mapFromFHIRImmunizationBundle(
              doseNumbers.map(
                (doseNumber): FHIRImmunizationResource => ({
                  resourceType: 'Immunization',
                  id: `synthetic-dose-${doseNumber}`,
                  status: 'completed',
                  vaccineCode: { coding: [{ code: 'synthetic-vaccine', display: 'Synthetic vaccine' }] },
                  patient: { type: 'Patient', reference: `Patient/${mockPatient.id}` },
                  encounter: null,
                  occurrenceDateTime: date,
                  protocolApplied: [{ doseNumberPositiveInt: doseNumber }],
                }),
              ),
            )
          : mapFromAmpathImmunizationEncounters(
              doseNumbers.map((doseNumber) => ({
                uuid: `synthetic-dose-${doseNumber}`,
                encounterDatetime: date,
                obs: [
                  {
                    concept: { uuid: concepts.vaccineUuid },
                    value: { uuid: 'synthetic-vaccine', display: 'Synthetic vaccine' },
                  },
                  { concept: { uuid: concepts.vaccinationDate }, value: date },
                  { concept: { uuid: concepts.status }, value: 'completed' },
                  { concept: { uuid: concepts.doseNumber }, value: doseNumber },
                ],
              })),
              fullConfig,
            );
      const mappedDoseNumbers = data[0].existingDoses.map((dose) => dose.doseNumber);
      mockUseImmunizations.mockReturnValue({
        data,
        isLoading: false,
        error: null,
        isValidating: false,
        mutate: vi.fn(),
        repairableEncounterUuid: null,
        repairEncounterProvider: null,
      });

      renderWithSwr(<ImmunizationsDetailedSummary patientUuid={mockPatient.id} launchStartVisitPrompt={vi.fn()} />);
      await waitForLoadingToFinish();

      expect(screen.getByText(/last dose on .*, Dose 3$/i)).toBeInTheDocument();
      await userEvent.setup().click(screen.getByRole('button', { name: 'Expand current row' }));
      const detail = screen.getByRole('table', { name: 'immunization dose sequence' });
      expect(within(detail).getAllByRole('row')).toHaveLength(4);
      for (const doseNumber of doseNumbers) {
        expect(within(detail).getByRole('cell', { name: String(doseNumber) })).toBeInTheDocument();
      }
      expect(data[0].existingDoses.map((dose) => dose.doseNumber)).toEqual(mappedDoseNumbers);
    },
  );

  it.each([
    { doses: [1, 5], dates: ['2026-10-16', '2026-10-16'], expectedDose: 5 },
    { doses: [5, 1], dates: ['2026-10-16', '2026-10-16'], expectedDose: 5 },
    { doses: [1, 1, 1], dates: ['2026-10-16', '2026-10-16', '2026-10-16'], expectedDose: 1 },
    { doses: [undefined, 1, 3], dates: ['2026-10-16', '2026-10-16', '2026-10-16'], expectedDose: 3 },
    { doses: [2.5, 1, 2], dates: ['2026-10-16', '2026-10-16', '2026-10-16'], expectedDose: 2 },
    { doses: [3, 1], dates: ['2026-10-15', '2026-10-16'], expectedDose: 1 },
    {
      doses: [1, 3],
      dates: ['2026-10-16T08:00:00-05:00', '2026-10-16T13:00:00Z'],
      expectedDose: 3,
    },
    {
      doses: [3, 1],
      dates: ['2026-10-16T08:00:00-05:00', '2026-10-16T09:00:00-05:00'],
      expectedDose: 1,
    },
  ])(
    'uses recorded dose $expectedDose for dates $dates and doses $doses, never record count',
    async ({ doses, dates, expectedDose }) => {
      mockUseImmunizations.mockReturnValue({
        data: [
          {
            vaccineUuid: 'synthetic-vaccine',
            vaccineName: 'Synthetic vaccine',
            existingDoses: doses.map((doseNumber, index) => ({
              ...mockImmunizationData[0].existingDoses[0],
              immunizationObsUuid: `synthetic-dose-${index}`,
              occurrenceDateTime: dates[index],
              doseNumber,
            })),
          },
        ],
        isLoading: false,
        error: null,
        isValidating: false,
        mutate: vi.fn(),
        repairableEncounterUuid: null,
        repairEncounterProvider: null,
      });

      renderWithSwr(<ImmunizationsDetailedSummary patientUuid={mockPatient.id} launchStartVisitPrompt={vi.fn()} />);
      await waitForLoadingToFinish();

      expect(screen.getByText(new RegExp(`last dose on .*, Dose ${expectedDose}$`, 'i'))).toBeInTheDocument();
    },
  );

  it('shows loading indicator when data is loading', async () => {
    mockUseImmunizations.mockReturnValueOnce({
      data: null,
      isLoading: true,
      error: null,
      isValidating: false,
      mutate: vi.fn(),
      repairableEncounterUuid: null,
      repairEncounterProvider: null,
    });

    renderWithSwr(<ImmunizationsDetailedSummary patientUuid={mockPatient.id} launchStartVisitPrompt={vi.fn()} />);

    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByText(/there are no immunizations to display/i)).not.toBeInTheDocument();
  });

  it('opens immunization form when add button is clicked during an active visit', async () => {
    mockUsePatientChartStore.mockReturnValue({
      patientUuid: 'patient-123',
      patient: null,
      visitContext: mockCurrentVisit,
      mutateVisitContext: vi.fn(),
      setPatient: vi.fn(),
      setVisitContext: vi.fn(),
    });

    const user = userEvent.setup();
    const mockLaunchStartVisitPrompt = vi.fn();
    mockUseVisitOrOfflineVisit.mockReturnValue({ currentVisit: { uuid: 'visit-uuid' } } as VisitReturnType);
    mockUseImmunizations.mockReturnValue({
      data: mockImmunizationData,
      isLoading: false,
      error: null,
      isValidating: false,
      mutate: vi.fn(),
      repairableEncounterUuid: null,
      repairEncounterProvider: null,
    });

    renderWithSwr(
      <ImmunizationsDetailedSummary patientUuid={mockPatient.id} launchStartVisitPrompt={mockLaunchStartVisitPrompt} />,
    );

    await waitForLoadingToFinish();

    const addButton = screen.getByTestId('add-immunizations-button');
    await user.click(addButton);

    expect(mockLaunchWorkspace).toHaveBeenCalledWith('vacunacion-form-workspace');
    expect(mockLaunchStartVisitPrompt).not.toHaveBeenCalled();
  });

  it('prompts to start visit when add button is clicked without an active visit', async () => {
    const user = userEvent.setup();
    const mockLaunchStartVisitPrompt = vi.fn();
    mockUsePatientChartStore.mockReturnValue({
      patientUuid: mockPatient.id,
      patient: mockPatient as unknown as fhir.Patient,
      visitContext: null,
      mutateVisitContext: null,
      setPatient: vi.fn(),
      setVisitContext: vi.fn(),
    });
    mockUseImmunizations.mockReturnValueOnce({
      data: mockImmunizationData,
      isLoading: false,
      error: null,
      isValidating: false,
      mutate: vi.fn(),
      repairableEncounterUuid: null,
      repairEncounterProvider: null,
    });

    renderWithSwr(
      <ImmunizationsDetailedSummary patientUuid={mockPatient.id} launchStartVisitPrompt={mockLaunchStartVisitPrompt} />,
    );

    await waitForLoadingToFinish();

    const addButton = screen.getByTestId('add-immunizations-button');
    await user.click(addButton);

    expect(mockLaunchStartVisitPrompt).toHaveBeenCalled();
    expect(mockLaunchWorkspace).not.toHaveBeenCalled();
  });

  it('sorts immunizations by latest dose date in descending order', async () => {
    const immunizationsWithDifferentDates = [
      {
        vaccineUuid: 'polio-uuid',
        vaccineName: 'Polio',
        existingDoses: [
          {
            immunizationObsUuid: '1',
            status: 'completed' as const,
            occurrenceDateTime: '2018-11-20T00:00:00.000Z',
            doseNumber: 1,
            note: [],
            visitUuid: 'visit-uuid',
            expirationDate: '2025-11-20T00:00:00.000Z',
            nextDoseDate: '2019-11-20T00:00:00.000Z',
            lotNumber: 'LOT123',
            manufacturer: 'Test Manufacturer',
          },
        ],
      },
      {
        vaccineUuid: 'hepatitis-b-uuid',
        vaccineName: 'Hepatitis B',
        existingDoses: [
          {
            immunizationObsUuid: '2',
            status: 'completed' as const,
            occurrenceDateTime: '2020-05-15T00:00:00.000Z',
            doseNumber: 1,
            note: [],
            visitUuid: 'visit-uuid',
            expirationDate: '2025-05-15T00:00:00.000Z',
            nextDoseDate: '2022-05-15T00:00:00.000Z',
            lotNumber: 'LOT456',
            manufacturer: 'Test Manufacturer',
          },
        ],
      },
    ];

    mockUseImmunizations.mockReturnValueOnce({
      data: immunizationsWithDifferentDates,
      isLoading: false,
      error: null,
      isValidating: false,
      mutate: vi.fn(),
      repairableEncounterUuid: null,
      repairEncounterProvider: null,
    });

    renderWithSwr(<ImmunizationsDetailedSummary patientUuid={mockPatient.id} launchStartVisitPrompt={vi.fn()} />);

    await waitForLoadingToFinish();

    expect(screen.getByText('Hepatitis B')).toBeInTheDocument();
    expect(screen.getByText('Polio')).toBeInTheDocument();
  });

  it('handles pagination for large datasets', async () => {
    // Create a large dataset (more than 10 items to trigger pagination)
    const largeImmunizationDataset = Array.from({ length: 15 }, (_, index) => ({
      vaccineUuid: `vaccine-${index}`,
      vaccineName: `Vaccine ${index + 1}`,
      existingDoses: [
        {
          immunizationObsUuid: `${index}`,
          status: 'completed' as const,
          occurrenceDateTime: `2020-01-${String(index + 1).padStart(2, '0')}T00:00:00.000Z`,
          doseNumber: 1,
          note: [],
          visitUuid: 'visit-uuid',
          expirationDate: '2025-01-01T00:00:00.000Z',
          nextDoseDate: '2025-01-01T00:00:00.000Z',
          lotNumber: `LOT${index}`,
          manufacturer: 'Test Manufacturer',
        },
      ],
    }));

    mockUseImmunizations.mockReturnValueOnce({
      data: largeImmunizationDataset,
      isLoading: false,
      error: null,
      isValidating: false,
      mutate: vi.fn(),
      repairableEncounterUuid: null,
      repairEncounterProvider: null,
    });

    renderWithSwr(<ImmunizationsDetailedSummary patientUuid={mockPatient.id} launchStartVisitPrompt={vi.fn()} />);

    await waitForLoadingToFinish();

    // Should show pagination controls
    expect(screen.getByText(/elementos por página/i)).toBeInTheDocument();
    // Check that we have multiple pages (15 items should create multiple pages)
    expect(screen.getAllByText(/of 2 pages/i).length).toBeGreaterThan(0);
  });

  it('displays sequence labels when available', async () => {
    const immunizationWithSequence = [
      {
        vaccineUuid: 'polio-uuid',
        vaccineName: 'Polio',
        existingDoses: [
          {
            immunizationObsUuid: '1',
            status: 'completed' as const,
            occurrenceDateTime: '2018-11-20T00:00:00.000Z',
            doseNumber: 1,
            note: [],
            visitUuid: 'visit-uuid',
            expirationDate: '2025-11-20T00:00:00.000Z',
            nextDoseDate: '2019-11-20T00:00:00.000Z',
            lotNumber: 'LOT123',
            manufacturer: 'Test Manufacturer',
          },
        ],
      },
    ];

    mockUseImmunizations.mockReturnValueOnce({
      data: immunizationWithSequence,
      isLoading: false,
      error: null,
      isValidating: false,
      mutate: vi.fn(),
      repairableEncounterUuid: null,
      repairEncounterProvider: null,
    });

    renderWithSwr(<ImmunizationsDetailedSummary patientUuid={mockPatient.id} launchStartVisitPrompt={vi.fn()} />);

    await waitForLoadingToFinish();

    // Should show sequence label in the recent vaccination column
    expect(screen.getByText(/Primary Series/i)).toBeInTheDocument();
  });

  it('formats dates correctly in standard mode', async () => {
    const immunizationWithSpecificDate = [
      {
        vaccineUuid: 'polio-uuid',
        vaccineName: 'Polio',
        existingDoses: [
          {
            immunizationObsUuid: '1',
            status: 'completed' as const,
            occurrenceDateTime: '2023-12-25T14:30:00.000Z',
            doseNumber: 1,
            note: [],
            visitUuid: 'visit-uuid',
            expirationDate: '2025-12-25T00:00:00.000Z',
            nextDoseDate: '2019-11-20T00:00:00.000Z',
            lotNumber: 'LOT123',
            manufacturer: 'Test Manufacturer',
          },
        ],
      },
    ];

    mockUseImmunizations.mockReturnValueOnce({
      data: immunizationWithSpecificDate,
      isLoading: false,
      error: null,
      isValidating: false,
      mutate: vi.fn(),
      repairableEncounterUuid: null,
      repairEncounterProvider: null,
    });

    renderWithSwr(<ImmunizationsDetailedSummary patientUuid={mockPatient.id} launchStartVisitPrompt={vi.fn()} />);

    await waitForLoadingToFinish();

    const formattedDate = formatDate(parseDate('2023-12-25T14:30:00.000Z'), {
      mode: 'standard',
      noToday: true,
      time: false,
    });
    expect(screen.getByText(new RegExp(`Last dose on ${formattedDate}`, 'i'))).toBeInTheDocument();
  });

  it('handles immunizations without doses gracefully', async () => {
    const immunizationWithoutDoses = [
      {
        vaccineUuid: 'polio-uuid',
        vaccineName: 'Polio',
        existingDoses: [],
      },
    ];

    mockUseImmunizations.mockReturnValueOnce({
      data: immunizationWithoutDoses,
      isLoading: false,
      error: null,
      isValidating: false,
      mutate: vi.fn(),
      repairableEncounterUuid: null,
      repairEncounterProvider: null,
    });

    renderWithSwr(<ImmunizationsDetailedSummary patientUuid={mockPatient.id} launchStartVisitPrompt={vi.fn()} />);

    await waitForLoadingToFinish();

    // Should show vaccine name but no date information
    expect(screen.getByText(/Polio/i)).toBeInTheDocument();
    expect(screen.queryByText(/Last dose on/i)).not.toBeInTheDocument();
  });

  it('hides every add action when the user lacks the edit privilege', async () => {
    mockUseSession.mockReturnValue(sessionWithoutEditPrivilege);
    mockUserHasAccess.mockReturnValue(false);
    mockUseImmunizations.mockReturnValue({
      data: mockImmunizationData,
      isLoading: false,
      error: null,
      isValidating: false,
      mutate: vi.fn(),
      repairableEncounterUuid: null,
      repairEncounterProvider: null,
    });

    renderWithSwr(<ImmunizationsDetailedSummary patientUuid={mockPatient.id} launchStartVisitPrompt={vi.fn()} />);

    await waitForLoadingToFinish();

    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.queryByTestId('add-immunizations-button')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^add$/i })).not.toBeInTheDocument();
  });
});
