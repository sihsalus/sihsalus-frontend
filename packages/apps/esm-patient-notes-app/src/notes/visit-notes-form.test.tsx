import {
  createAttachment,
  getDefaultsFromConfigSchema,
  showModal,
  showSnackbar,
  type UploadedFile,
  useConfig,
  userHasAccess,
  useSession,
} from '@openmrs/esm-framework';
import { type PatientWorkspace2DefinitionProps } from '@openmrs/esm-patient-common-lib';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import dayjs from 'dayjs';
import {
  ConfigMock,
  diagnosisSearchResponse,
  getByTextWithMarkup,
  mockFetchLocationByUuidResponse,
  mockFetchProviderByUuidResponse,
  mockPatient,
  mockSessionDataResponse,
} from 'test-utils';
import { type ConfigObject, configSchema } from '../config-schema';
import { defaultVisitNoteClinicalConceptUuids } from './visit-note-config-schema';
import {
  assertCanonicalVisitNoteCanBeCreated,
  fetchDiagnosisConceptByUuid,
  fetchDiagnosisConceptsByName,
  fetchPrestacionalConceptsByName,
  saveCanonicalVisitNote,
  updateVisitNote,
  useCanonicalVisitNoteEncounter,
  useProviderSignatureDetails,
  useVisitNoteClinicalContext,
} from './visit-notes.resource';
import VisitNotesForm, {
  type EditableVisitNoteEncounter,
  getSubmittedEncounterDatetime,
  parseOpenmrsDateValue,
  toOpenmrsDateValue,
  type VisitNotesFormProps,
} from './visit-notes-form.workspace';

const defaultProps: PatientWorkspace2DefinitionProps<VisitNotesFormProps, {}> = {
  closeWorkspace: vi.fn(),
  workspaceProps: {
    formContext: 'creating' as const,
  },
  groupProps: {
    patient: mockPatient as unknown as fhir.Patient,
    patientUuid: mockPatient.id,
    visitContext: {
      uuid: 'active-visit-uuid',
      location: {
        uuid: 'operational-location-uuid',
        display: 'UPSS - CONSULTA EXTERNA',
      },
    } as never,
    mutateVisitContext: null,
  },
  launchChildWorkspace: vi.fn(),
  windowProps: {},
  workspaceName: '',
  windowName: '',
  isRootWorkspace: false,
  showActionMenu: true,
};

function renderVisitNotesForm(
  workspaceProps: Partial<VisitNotesFormProps> = {},
  groupProps: Partial<typeof defaultProps.groupProps> = {},
) {
  mockUseCanonicalVisitNoteEncounter.mockReturnValue({
    status: 'ready',
    encounter: workspaceProps.encounter
      ? ({
          ...workspaceProps.encounter,
          encounterDatetime: workspaceProps.encounter.rawDatetime,
          visit: {
            uuid: groupProps.visitContext?.uuid ?? defaultProps.groupProps.visitContext?.uuid,
          },
        } as never)
      : null,
    isValidating: false,
    mutate: vi.fn(),
    revalidationError: null,
  });
  const props = {
    ...defaultProps,
    workspaceProps: { ...defaultProps.workspaceProps, ...workspaceProps },
    groupProps: { ...defaultProps.groupProps, ...groupProps },
  };
  render(<VisitNotesForm {...props} />);
}

const mockFetchDiagnosisConceptsByName = vi.mocked(fetchDiagnosisConceptsByName);
const mockFetchDiagnosisConceptByUuid = vi.mocked(fetchDiagnosisConceptByUuid);
const mockFetchPrestacionalConceptsByName = vi.mocked(fetchPrestacionalConceptsByName);
const mockAssertCanonicalVisitNoteCanBeCreated = vi.mocked(assertCanonicalVisitNoteCanBeCreated);
const mockSaveCanonicalVisitNote = vi.mocked(saveCanonicalVisitNote);
const mockShowSnackbar = vi.mocked(showSnackbar);
const mockUpdateVisitNote = vi.mocked(updateVisitNote);
const mockUseProviderSignatureDetails = vi.mocked(useProviderSignatureDetails);
const mockUseVisitNoteClinicalContext = vi.mocked(useVisitNoteClinicalContext);
const mockUseCanonicalVisitNoteEncounter = vi.mocked(useCanonicalVisitNoteEncounter);
const mockUseConfig = vi.mocked(useConfig<ConfigObject>);
const mockUseSession = vi.mocked(useSession);
const mockUserHasAccess = vi.mocked(userHasAccess);

const getMockConfig = (overrides: Partial<ConfigObject> = {}): ConfigObject => {
  const defaults = getDefaultsFromConfigSchema(configSchema);
  return {
    ...defaults,
    ...ConfigMock,
    ...overrides,
    visitNoteConfig: {
      ...defaultVisitNoteClinicalConceptUuids,
      ...defaults.visitNoteConfig,
      ...ConfigMock.visitNoteConfig,
      ...overrides.visitNoteConfig,
    },
  } as ConfigObject;
};

vi.mock('lodash-es/debounce', () => ({ default: vi.fn((fn) => fn) }));

vi.mock('./visit-notes.resource', async () => ({
  // Pure P/D/R mapping helpers carry no side effects — use the real ones.
  ...(await vi.importActual<typeof import('./visit-notes.resource')>('./visit-notes.resource')),
  fetchDiagnosisConceptsByName: vi.fn(),
  fetchDiagnosisConceptByUuid: vi.fn(),
  fetchPrestacionalConceptsByName: vi.fn(),
  assertCanonicalVisitNoteCanBeCreated: vi.fn(),
  updateVisitNote: vi.fn(),
  useLocationUuid: vi.fn().mockImplementation(() => ({
    data: mockFetchLocationByUuidResponse.data.uuid,
  })),
  useProviderUuid: vi.fn().mockImplementation(() => ({
    data: mockFetchProviderByUuidResponse.data.uuid,
  })),
  saveCanonicalVisitNote: vi.fn(),
  useCanonicalVisitNoteEncounter: vi.fn(),
  useProviderSignatureDetails: vi.fn().mockImplementation(() => ({
    providerSignatureDetails: {
      name: 'Test Provider',
      professionalRegistration: 'CMP-12345',
    },
  })),
  useVisitNoteClinicalContext: vi.fn().mockImplementation(() => ({
    clinicalContext: {},
  })),
  useVisitNotes: vi.fn().mockImplementation(() => ({
    mutateVisitNotes: vi.fn(),
  })),
}));

mockUseSession.mockReturnValue(mockSessionDataResponse.data);
mockUseConfig.mockReturnValue(getMockConfig());

beforeEach(() => {
  vi.clearAllMocks();
  mockUserHasAccess.mockReturnValue(true);
  mockUseSession.mockReturnValue(mockSessionDataResponse.data);
  mockUseConfig.mockReturnValue(getMockConfig());
  mockFetchDiagnosisConceptsByName.mockResolvedValue([]);
  mockFetchDiagnosisConceptByUuid.mockResolvedValue({
    uuid: '789',
    display: 'Diabetes Mellitus',
    names: [{ display: 'E149', conceptNameType: 'SHORT' }],
  });
  mockFetchPrestacionalConceptsByName.mockResolvedValue([]);
  mockAssertCanonicalVisitNoteCanBeCreated.mockResolvedValue();
  mockUseCanonicalVisitNoteEncounter.mockReturnValue({
    status: 'ready',
    encounter: null,
    isValidating: false,
    mutate: vi.fn(),
    revalidationError: null,
  });
  mockUseProviderSignatureDetails.mockReturnValue({
    providerSignatureDetails: {
      name: 'Test Provider',
      professionalRegistration: 'CMP-12345',
    },
    error: undefined,
    isLoading: false,
  });
  mockUseVisitNoteClinicalContext.mockReturnValue({
    clinicalContext: {},
    error: undefined,
    isLoading: false,
    isValidating: false,
  });
});

test('delegates the default current encounter time to the server and preserves an explicitly selected date', () => {
  const selectedDate = new Date('2026-07-01T09:15:00.000-05:00');

  expect(getSubmittedEncounterDatetime(selectedDate, false)).toBeUndefined();
  expect(getSubmittedEncounterDatetime(selectedDate, true)).toContain('2026-07-01');
});

test('normalizes the next appointment Date value for the OpenMRS REST payload', () => {
  const date = parseOpenmrsDateValue('2026-08-23T14:30:00.000-05:00');

  expect(date).toBeInstanceOf(Date);
  expect(toOpenmrsDateValue(date)).toBe('2026-08-23');
  expect(toOpenmrsDateValue(null)).toBeUndefined();
});

test('keeps the time of day when the date-only picker resolves to midnight', () => {
  // OpenmrsDatePicker is date-only: picking a day yields local midnight.
  const pickedToday = new Date(2026, 6, 1, 0, 0, 0, 0);
  const now = new Date(2026, 6, 1, 14, 32, 5, 0);

  const submitted = getSubmittedEncounterDatetime(pickedToday, true, now);

  expect(submitted).toContain('2026-07-01');
  expect(dayjs(submitted).hour()).toBe(14);
  expect(dayjs(submitted).minute()).toBe(32);
});

test('submits an encounter datetime inside a visit that started earlier the same day', () => {
  const visitStart = new Date(2026, 6, 1, 8, 30, 0, 0);
  const pickedToday = new Date(2026, 6, 1, 0, 0, 0, 0);
  const now = new Date(2026, 6, 1, 10, 0, 0, 0);

  const submitted = getSubmittedEncounterDatetime(pickedToday, true, now);

  expect(dayjs(submitted).isAfter(visitStart)).toBe(true);
});

test('closes the visit summary workspace when its edit privilege is denied', async () => {
  const closeWorkspace = vi.fn();
  mockUserHasAccess.mockReturnValue(false);

  render(<VisitNotesForm {...defaultProps} closeWorkspace={closeWorkspace} />);

  expect(screen.queryByText(/visit note/i)).not.toBeInTheDocument();
  await waitFor(() =>
    expect(closeWorkspace).toHaveBeenCalledWith({
      closeWindow: true,
      discardUnsavedChanges: true,
    }),
  );
  expect(mockUserHasAccess).toHaveBeenCalledWith('app:hoja.clinica.resumenConsulta.editar', expect.anything());
});

test('renders outpatient clinical context as a non-editable visit summary', () => {
  mockFetchDiagnosisConceptsByName.mockResolvedValue([]);

  renderVisitNotesForm();

  expect(screen.getByLabelText(/visit date/i)).toBeInTheDocument();
  expect(screen.getByText(/Test Provider/i)).toBeInTheDocument();
  expect(screen.getByText(/CMP-12345/i)).toBeInTheDocument();
  expect(screen.getByText(/clinical summary/i)).toBeInTheDocument();
  expect(screen.queryByText(/chief complaint/i)).not.toBeInTheDocument();
  expect(screen.queryByText(/objective \/ physical exam/i)).not.toBeInTheDocument();
  expect(screen.getByText(/read-only/i)).toBeInTheDocument();
  expect(screen.queryByRole('textbox', { name: /chief complaint/i })).not.toBeInTheDocument();
  expect(screen.queryByRole('textbox', { name: /objective \/ physical exam/i })).not.toBeInTheDocument();
  expect(screen.getByRole('textbox', { name: /additional notes/i })).toBeInTheDocument();
  expect(screen.getByRole('searchbox', { name: /enter primary diagnoses/i })).toBeInTheDocument();
  expect(screen.getByRole('searchbox', { name: /enter secondary diagnoses/i })).toBeInTheDocument();
  expect(screen.getByRole('searchbox', { name: /indique el código prestacional/i })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /add image/i })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /discard/i })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /save and close/i })).toBeInTheDocument();
});

test('keeps the resolved form visible but blocks saving when background verification fails', async () => {
  const user = userEvent.setup();
  mockUseCanonicalVisitNoteEncounter.mockReturnValue({
    status: 'ready',
    encounter: null,
    isValidating: false,
    mutate: vi.fn(),
    revalidationError: new Error('network unavailable'),
  });

  render(<VisitNotesForm {...defaultProps} />);

  await user.type(screen.getByRole('textbox', { name: /additional notes/i }), 'Synthetic note');
  expect(screen.getByText('The visit summary could not be refreshed')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /save and close/i })).toBeDisabled();
  expect(mockSaveCanonicalVisitNote).not.toHaveBeenCalled();
});

test('preserves non-ambulatory Visit Notes behavior for a legacy display-only diagnosis', async () => {
  const user = userEvent.setup();
  mockFetchDiagnosisConceptsByName.mockResolvedValue([
    { uuid: 'legacy-display-only', display: 'F15.5 - Trastorno mental' },
  ]);
  mockSaveCanonicalVisitNote.mockResolvedValueOnce({
    status: 201,
    data: { uuid: 'non-ambulatory-encounter' },
  } as Awaited<ReturnType<typeof saveCanonicalVisitNote>>);

  renderVisitNotesForm();
  await user.type(screen.getByPlaceholderText('Choose a primary diagnosis'), 'F15.5');
  await user.click(
    await screen.findByRole('button', {
      name: 'F15.5 - Trastorno mental',
    }),
  );
  await selectCodigoPrestacional(user);
  await user.click(screen.getByRole('button', { name: /Save and close/i }));

  await waitFor(() => expect(mockSaveCanonicalVisitNote).toHaveBeenCalledOnce());
});

test('keeps the resolved form mounted while revalidating and blocks saving until verification completes', async () => {
  const user = userEvent.setup();
  mockUseCanonicalVisitNoteEncounter.mockReturnValue({
    status: 'ready',
    encounter: null,
    isValidating: true,
    mutate: vi.fn(),
    revalidationError: null,
  });

  render(<VisitNotesForm {...defaultProps} />);

  await user.type(screen.getByRole('textbox', { name: /additional notes/i }), 'Synthetic note');
  expect(screen.getByText('Verifying the visit summary')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /save and close/i })).toBeDisabled();
});

test('shows saved outpatient context as values that cannot be edited', async () => {
  const user = userEvent.setup();
  mockUseVisitNoteClinicalContext.mockReturnValue({
    clinicalContext: {
      chiefComplaint: 'Fever and cough',
      biologicalFunctions: 'Appetite: decreased',
    },
    error: undefined,
    isLoading: false,
    isValidating: false,
  });

  renderVisitNotesForm();

  await user.click(screen.getByRole('button', { name: /clinical summary/i }));
  expect(screen.getByText('Fever and cough')).toBeInTheDocument();
  expect(screen.getByText('Appetite: decreased')).toBeInTheDocument();
  expect(screen.queryByText('Hydration and follow-up')).not.toBeInTheDocument();
  expect(screen.queryByText('SOAP assessment')).not.toBeInTheDocument();
  expect(screen.queryByRole('textbox', { name: /chief complaint/i })).not.toBeInTheDocument();
  expect(screen.queryByRole('textbox', { name: /biological functions/i })).not.toBeInTheDocument();
  expect(screen.queryByRole('textbox', { name: /treatment plan/i })).not.toBeInTheDocument();
});

test('typing in the diagnosis search input triggers a search', async () => {
  const user = userEvent.setup();

  mockFetchDiagnosisConceptsByName.mockResolvedValue(diagnosisSearchResponse.results);

  renderVisitNotesForm();

  const searchBox = screen.getByPlaceholderText('Choose a primary diagnosis');
  await user.type(searchBox, 'Diabetes Mellitus');

  // Wait for the search results to appear
  const targetSearchResult = await screen.findByRole('button', {
    name: 'E14.9 - Diabetes Mellitus',
  });
  expect(targetSearchResult).toBeInTheDocument();
  expect(
    screen.getByRole('button', {
      name: 'E11.9 - Diabetes Mellitus, Type II',
    }),
  ).toBeInTheDocument();

  // clicking on a search result displays the selected diagnosis as a tag
  await user.click(targetSearchResult);
  expect(screen.getByTitle('E14.9 - Diabetes Mellitus')).toBeInTheDocument();
  const diabetesMellitusTag = screen.getByTitle(/^E14\.9 - Diabetes Mellitus$/i);
  expect(diabetesMellitusTag).toBeInTheDocument();

  const closeTagButton = screen.getByRole('button', { name: /clear filter/i });
  // Clicking the close button on the tag removes the selected diagnosis
  await user.click(closeTagButton);
  // no selected diagnoses left
  expect(screen.getByText(/No diagnosis selected — Enter a diagnosis above/i)).toBeInTheDocument();
});

test('enables saving when a diagnosis is added without editing another clinical field', async () => {
  const user = userEvent.setup();
  mockFetchDiagnosisConceptsByName.mockResolvedValue(diagnosisSearchResponse.results);

  renderVisitNotesForm();

  const submitButton = screen.getByRole('button', { name: /Save and close/i });
  expect(submitButton).toBeDisabled();

  const searchBox = screen.getByPlaceholderText('Choose a primary diagnosis');
  await user.type(searchBox, 'Diabetes Mellitus');
  await user.click(
    await screen.findByRole('button', {
      name: 'E14.9 - Diabetes Mellitus',
    }),
  );

  expect(submitButton).toBeEnabled();
});

test('formats CIE-10 diagnosis search results and selected tags for readability', async () => {
  const user = userEvent.setup();

  mockFetchDiagnosisConceptsByName.mockResolvedValue([
    {
      uuid: 'cie10-f155',
      display: 'TRASTORNOS MENTALES Y DEL COMPORTAMIENTO DEBIDOS AL USO DE OTROS ESTIMULANTES INCLUIDA (F155)',
    },
  ]);

  renderVisitNotesForm();

  const searchBox = screen.getByPlaceholderText('Choose a primary diagnosis');
  await user.type(searchBox, 'f');

  const formattedDiagnosis =
    'F155 - Trastornos mentales y del comportamiento debidos al uso de otros estimulantes incluida';
  const diagnosisOption = await screen.findByRole('button', {
    name: formattedDiagnosis,
  });
  expect(diagnosisOption).toBeInTheDocument();

  await user.click(diagnosisOption);

  expect(screen.getByTitle(formattedDiagnosis)).toBeInTheDocument();
});

test('uses the CIE-10 concept mapping when the diagnosis name does not contain the code', async () => {
  const user = userEvent.setup();

  mockFetchDiagnosisConceptsByName.mockResolvedValue([
    {
      uuid: 'cie10-e119',
      display: 'Diabetes mellitus tipo II',
      conceptMappings: [
        {
          conceptReferenceTerm: {
            code: 'E11.9',
            conceptSource: { name: 'ICD-10-WHO' },
          },
        },
      ],
    },
  ]);

  renderVisitNotesForm();

  await user.type(screen.getByPlaceholderText('Choose a primary diagnosis'), 'diabetes');
  const diagnosisOption = await screen.findByRole('button', {
    name: 'E11.9 - Diabetes mellitus tipo II',
  });
  await user.click(diagnosisOption);

  expect(screen.getByTitle('E11.9 - Diabetes mellitus tipo II')).toBeInTheDocument();
});

test('links both coded fields to their configured official Peruvian references', () => {
  renderVisitNotesForm();

  expect(
    screen.getByRole('link', {
      name: /official MINSA CIE-10 catalog/i,
    }),
  ).toHaveAttribute('href', 'https://www.minsa.gob.pe/reunis/index.asp?niv=1&op=3');
  expect(
    screen.getByRole('link', {
      name: /official SIS reference for FUA prestational codes/i,
    }),
  ).toHaveAttribute('href', 'https://www.gob.pe/institucion/sis/normas-legales/7772769-000002-2026-sis-grep');
});

test('renders an error message when no matching diagnoses are found', async () => {
  const user = userEvent.setup();
  mockFetchDiagnosisConceptsByName.mockResolvedValue([]);

  renderVisitNotesForm();

  const searchBox = screen.getByPlaceholderText('Choose a primary diagnosis');
  await user.type(searchBox, 'COVID-21');

  await screen.findByText(/No diagnoses found/i);
  expect(getByTextWithMarkup('No diagnoses found matching "COVID-21"')).toBeInTheDocument();
});

test('searches and saves one selected codigo prestacional concept', async () => {
  const user = userEvent.setup();

  mockUseConfig.mockReturnValue(getMockConfig({ prestacionalConceptSourceName: 'Codigos Prestacionales' }));
  mockFetchDiagnosisConceptsByName.mockResolvedValue(diagnosisSearchResponse.results);
  mockFetchPrestacionalConceptsByName.mockResolvedValue([
    { uuid: 'prestacional-001', display: '001 - Consulta externa' },
    { uuid: 'prestacional-002', display: '002 - Control ambulatorio' },
  ]);
  mockSaveCanonicalVisitNote.mockResolvedValueOnce({
    status: 201,
    data: { uuid: 'new-visit-note-encounter-uuid' },
  } as Awaited<ReturnType<typeof saveCanonicalVisitNote>>);

  renderVisitNotesForm();

  const diagnosisSearchBox = screen.getByPlaceholderText('Choose a primary diagnosis');
  await user.type(diagnosisSearchBox, 'Diabetes Mellitus');
  await user.click(await screen.findByRole('button', { name: 'E14.9 - Diabetes Mellitus' }));

  const codigoPrestacionalSearchBox = screen.getByRole('searchbox', {
    name: /indique el código prestacional/i,
  });
  await user.type(codigoPrestacionalSearchBox, 'consulta');

  await waitFor(() =>
    expect(mockFetchPrestacionalConceptsByName).toHaveBeenCalledWith('consulta', 'Codigos Prestacionales'),
  );
  await user.click(await screen.findByRole('button', { name: '001 - Consulta externa' }));

  expect(screen.getByTitle('001 - Consulta externa')).toBeInTheDocument();
  expect(codigoPrestacionalSearchBox).toBeDisabled();
  expect(screen.queryByRole('button', { name: '002 - Control ambulatorio' })).not.toBeInTheDocument();

  const submitButton = screen.getByRole('button', { name: /Save and close/i });
  await user.click(submitButton);

  await waitFor(() => expect(mockSaveCanonicalVisitNote).toHaveBeenCalledTimes(1));
  expect(mockSaveCanonicalVisitNote).toHaveBeenCalledWith(
    expect.any(AbortController),
    expect.objectContaining({
      obs: expect.arrayContaining([
        expect.objectContaining({
          concept: {
            display: '',
            uuid: defaultVisitNoteClinicalConceptUuids.codigoPrestacionalConceptUuid,
          },
          formFieldNamespace: 'visit-notes',
          formFieldPath: 'codigo-prestacional',
          // The selected catalog concept goes out as valueCoded. Sending its display
          // text instead would require a Text question, and the previous target (the
          // catalog ConvSet, datatype N/A) rejected every value with "Don't know how
          // to handle ZZ", aborting the whole encounter.
          value: 'prestacional-001',
        }),
      ]),
    }),
  );
});

test('does not save a diagnosis that only looks like CIE-10 without a catalog mapping', async () => {
  const user = userEvent.setup();
  mockFetchDiagnosisConceptsByName.mockResolvedValue([
    { uuid: 'legacy-display-only', display: 'F15.5 - Trastorno mental' },
  ]);
  mockFetchPrestacionalConceptsByName.mockResolvedValue([
    { uuid: 'prestacional-001', display: '001 - Consulta externa' },
  ]);

  renderVisitNotesForm(
    {},
    {
      visitContext: {
        uuid: 'active-visit-uuid',
        visitType: { uuid: 'b1f0e8a1-9c5d-4f0e-8892-81f3140fbc09' },
        location: { uuid: 'operational-location-uuid' },
      } as never,
    },
  );

  await user.type(screen.getByPlaceholderText('Choose a primary diagnosis'), 'F15.5');
  await user.click(await screen.findByRole('button', { name: 'F15.5 - Trastorno mental' }));
  await user.type(screen.getByRole('searchbox', { name: /indique el código prestacional/i }), 'consulta');
  await user.click(await screen.findByRole('button', { name: '001 - Consulta externa' }));
  await user.click(screen.getByRole('button', { name: /Save and close/i }));

  expect(await screen.findByText(/must have a CIE-10 catalog mapping/i)).toBeInTheDocument();
  expect(mockSaveCanonicalVisitNote).not.toHaveBeenCalled();
});

test('does not save two primary diagnoses in Consulta Externa', async () => {
  const user = userEvent.setup();
  mockFetchDiagnosisConceptsByName.mockResolvedValue(diagnosisSearchResponse.results);

  renderVisitNotesForm(
    {},
    {
      visitContext: {
        uuid: 'active-visit-uuid',
        visitType: { uuid: 'b1f0e8a1-9c5d-4f0e-8892-81f3140fbc09' },
        location: { uuid: 'operational-location-uuid' },
      } as never,
    },
  );

  const searchBox = screen.getByPlaceholderText('Choose a primary diagnosis');
  await user.type(searchBox, 'Diabetes');
  await user.click(await screen.findByRole('button', { name: 'E14.9 - Diabetes Mellitus' }));
  await user.type(searchBox, 'Diabetes');
  await user.click(
    await screen.findByRole('button', {
      name: 'E11.9 - Diabetes Mellitus, Type II',
    }),
  );
  await selectCodigoPrestacional(user);
  await user.click(screen.getByRole('button', { name: /Save and close/i }));

  expect(await screen.findByText(/requires exactly one primary diagnosis/i)).toBeInTheDocument();
  expect(mockSaveCanonicalVisitNote).not.toHaveBeenCalled();
});

test('resolves colegiatura from the configured Provider attribute type', () => {
  renderVisitNotesForm();

  expect(mockUseProviderSignatureDetails).toHaveBeenCalledWith(
    mockSessionDataResponse.data.currentProvider.uuid,
    '0da4d3db-4385-40de-a4b0-fd8d89c4ec10',
  );
});

test('puts a mapped SIS code before the prestational concept name', async () => {
  const user = userEvent.setup();
  mockFetchPrestacionalConceptsByName.mockResolvedValue([
    {
      uuid: 'prestacional-056',
      display: 'Consulta externa',
      conceptMappings: [
        {
          conceptReferenceTerm: {
            code: '056',
            conceptSource: { name: 'SIS' },
          },
        },
      ],
    },
  ]);

  renderVisitNotesForm();

  await user.type(
    screen.getByRole('searchbox', {
      name: /indique el código prestacional/i,
    }),
    'consulta',
  );
  const prestacionalOption = await screen.findByRole('button', {
    name: '056 - Consulta externa',
  });
  await user.click(prestacionalOption);

  expect(screen.getByTitle('056 - Consulta externa')).toBeInTheDocument();
});

test('allows only one in-flight create when submit is triggered twice synchronously', async () => {
  const user = userEvent.setup();
  let resolveSave: (value: Awaited<ReturnType<typeof saveCanonicalVisitNote>>) => void;
  mockSaveCanonicalVisitNote.mockImplementationOnce(
    () => new Promise((resolve) => (resolveSave = resolve)) as ReturnType<typeof saveCanonicalVisitNote>,
  );
  mockFetchDiagnosisConceptsByName.mockResolvedValue(diagnosisSearchResponse.results);

  renderVisitNotesForm();
  await user.type(screen.getByPlaceholderText('Choose a primary diagnosis'), 'Diabetes Mellitus');
  await user.click(await screen.findByRole('button', { name: 'E14.9 - Diabetes Mellitus' }));
  await selectCodigoPrestacional(user);

  const submitButton = screen.getByRole('button', { name: /Save and close/i });
  fireEvent.click(submitButton);
  fireEvent.click(submitButton);

  await waitFor(() => expect(mockSaveCanonicalVisitNote).toHaveBeenCalledTimes(1));
  resolveSave({ status: 201, data: { uuid: 'created' } } as Awaited<ReturnType<typeof saveCanonicalVisitNote>>);
});

test('blocks saving until a catalog concept backs the mandatory codigo prestacional', async () => {
  const user = userEvent.setup();

  mockFetchDiagnosisConceptsByName.mockResolvedValue(diagnosisSearchResponse.results);

  renderVisitNotesForm();

  const diagnosisSearchBox = screen.getByPlaceholderText('Choose a primary diagnosis');
  await user.type(diagnosisSearchBox, 'Diabetes Mellitus');
  await user.click(await screen.findByRole('button', { name: 'E14.9 - Diabetes Mellitus' }));

  await user.click(screen.getByRole('button', { name: /Save and close/i }));

  // The label says "Obligatorio", so free text without a catalog selection must
  // not produce an encounter at all.
  expect(await screen.findByText('Seleccione un código prestacional del catálogo')).toBeInTheDocument();
  expect(mockSaveCanonicalVisitNote).not.toHaveBeenCalled();
});

test('closes the form and the workspace when the cancel button is clicked', async () => {
  const user = userEvent.setup();

  renderVisitNotesForm();

  const cancelButton = screen.getByRole('button', { name: /Discard/i });
  await user.click(cancelButton);

  expect(defaultProps.closeWorkspace).toHaveBeenCalledTimes(1);
});

async function selectCodigoPrestacional(user: ReturnType<typeof userEvent.setup>) {
  mockFetchPrestacionalConceptsByName.mockResolvedValue([
    { uuid: 'prestacional-001', display: '001 - Consulta externa' },
  ]);
  const searchBox = screen.getByRole('searchbox', {
    name: /indique el código prestacional/i,
  });
  await user.type(searchBox, 'consulta');
  await user.click(await screen.findByRole('button', { name: '001 - Consulta externa' }));
}

test('renders a success snackbar upon successfully recording a visit note', async () => {
  const user = userEvent.setup();
  const mockConsoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

  const successPayload = {
    encounterProviders: expect.arrayContaining([
      {
        encounterRole: ConfigMock.visitNoteConfig.clinicianEncounterRole,
        provider: mockSessionDataResponse.data.currentProvider.uuid,
      },
    ]),
    encounterType: ConfigMock.visitNoteConfig.encounterTypeUuid,
    form: ConfigMock.visitNoteConfig.formConceptUuid,
    location: 'operational-location-uuid',
    obs: expect.arrayContaining([
      {
        concept: { display: '', uuid: '162169AAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' },
        value: 'Sample clinical note',
      },
      {
        concept: {
          display: '',
          uuid: defaultVisitNoteClinicalConceptUuids.therapeuticIndicationsConceptUuid,
        },
        formFieldNamespace: 'visit-notes',
        formFieldPath: 'therapeutic-indications',
        value: 'Dieta baja en sal y caminata diaria',
      },
    ]),
    patient: mockPatient.id,
    visit: 'active-visit-uuid',
  };

  mockSaveCanonicalVisitNote.mockResolvedValueOnce({
    status: 201,
    data: { uuid: 'new-visit-note-encounter-uuid' },
  } as Awaited<ReturnType<typeof saveCanonicalVisitNote>>);
  mockFetchDiagnosisConceptsByName.mockResolvedValue(diagnosisSearchResponse.results);
  mockUseVisitNoteClinicalContext.mockReturnValue({
    clinicalContext: {
      chiefComplaint: 'Cough and fever from outpatient care',
      therapeuticIndications: 'Mantener actividad física',
    },
    error: undefined,
    isLoading: false,
    isValidating: false,
  });

  renderVisitNotesForm(
    {},
    {
      visitContext: {
        uuid: 'active-visit-uuid',
        visitType: {
          uuid: 'b1f0e8a1-9c5d-4f0e-8892-81f3140fbc09',
        },
        location: {
          uuid: 'operational-location-uuid',
          display: 'UPSS - CONSULTA EXTERNA',
        },
      } as never,
    },
  );

  const clinicalNote = screen.getByRole('textbox', {
    name: /Additional notes/i,
  });
  const therapeuticIndications = screen.getByRole('textbox', {
    name: /Non-pharmacological instructions/i,
  });
  const searchBox = screen.getByPlaceholderText('Choose a primary diagnosis');
  await user.type(searchBox, 'Diabetes Mellitus');
  const [targetSearchResult] = await screen.findAllByRole('button', {
    name: /Diabetes Mellitus/i,
  });
  expect(targetSearchResult).toBeInTheDocument();

  await user.click(targetSearchResult);

  expect(screen.getByText('Cough and fever from outpatient care')).toBeInTheDocument();
  expect(screen.queryByRole('textbox', { name: /Chief complaint/i })).not.toBeInTheDocument();
  await user.clear(clinicalNote);
  await user.type(clinicalNote, 'Sample clinical note');
  expect(clinicalNote).toHaveValue('Sample clinical note');
  expect(therapeuticIndications).toHaveValue('Mantener actividad física');
  await user.clear(therapeuticIndications);
  await user.type(therapeuticIndications, 'Dieta baja en sal y caminata diaria');

  const submitButton = screen.getByRole('button', { name: /Save and close/i });
  await selectCodigoPrestacional(user);
  await user.click(submitButton);

  await waitFor(() => expect(mockSaveCanonicalVisitNote).toHaveBeenCalledTimes(1));
  expect(mockSaveCanonicalVisitNote).toHaveBeenCalledWith(
    expect.any(AbortController),
    expect.objectContaining(successPayload),
  );
  const submittedPayload = mockSaveCanonicalVisitNote.mock.calls[0][1];
  expect(
    submittedPayload.obs.some(
      (observation) =>
        'concept' in observation &&
        observation.concept?.uuid === defaultVisitNoteClinicalConceptUuids.chiefComplaintConceptUuid,
    ),
  ).toBe(false);
  await waitFor(() =>
    expect(mockShowSnackbar).toHaveBeenCalledWith({
      isLowContrast: true,
      kind: 'success',
      subtitle: 'It is now visible on the Visits page',
      title: 'Visit note saved',
    }),
  );
  mockConsoleError.mockRestore();
});

test('renders an error snackbar if there was a problem recording a condition', async () => {
  const user = userEvent.setup();

  const error = {
    message: 'Internal Server Error',
    response: {
      status: 500,
      statusText: 'Internal Server Error',
    },
  };

  mockSaveCanonicalVisitNote.mockRejectedValueOnce(error);
  mockFetchDiagnosisConceptsByName.mockResolvedValue(diagnosisSearchResponse.results);

  renderVisitNotesForm();

  const submitButton = screen.getByRole('button', { name: /Save and close/i });

  const searchBox = screen.getByPlaceholderText('Choose a primary diagnosis');
  await user.type(searchBox, 'Diabetes Mellitus');
  const [targetSearchResult] = await screen.findAllByRole('button', {
    name: /Diabetes Mellitus/i,
  });
  expect(targetSearchResult).toBeInTheDocument();

  await user.click(targetSearchResult);

  const clinicalNote = screen.getByRole('textbox', {
    name: /Additional notes/i,
  });
  await user.clear(clinicalNote);
  await user.type(clinicalNote, 'Sample clinical note');
  expect(clinicalNote).toHaveValue('Sample clinical note');

  await selectCodigoPrestacional(user);

  await user.click(submitButton);

  expect(mockShowSnackbar).toHaveBeenCalledWith({
    isLowContrast: false,
    kind: 'error',
    subtitle: 'The visit note could not be saved.',
    title: 'Error saving visit note',
  });
});

test('initializes form with existing encounter data when in edit mode', () => {
  const mockEncounter = {
    id: '123',
    uuid: '123',
    datetime: '20/03/2024',
    rawDatetime: '2024-03-20T10:00:00.000Z',
    obs: [
      {
        concept: { uuid: '162169AAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' },
        value: 'Existing clinical note',
      },
    ],
    diagnoses: [
      {
        uuid: '456',
        diagnosis: {
          coded: {
            uuid: '789',
            display: 'Diabetes Mellitus',
            conceptMappings: [
              {
                conceptReferenceTerm: {
                  code: 'E14.9',
                  conceptSource: { name: 'ICD-10' },
                },
              },
            ],
          },
        },
        certainty: 'PROVISIONAL',
        rank: 1,
        display: 'Diabetes Mellitus',
      },
    ],
  };

  renderVisitNotesForm({
    formContext: 'editing',
    encounter: mockEncounter as unknown as EditableVisitNoteEncounter,
  });

  // Verify date is pre-filled
  expect(screen.getByLabelText(/visit date/i)).toHaveValue('20/03/2024');

  // Verify clinical note is pre-filled
  expect(screen.getByRole('textbox', { name: /additional notes/i })).toHaveValue('Existing clinical note');

  // Verify diagnosis is pre-filled
  expect(screen.getByTitle('E14.9 - Diabetes Mellitus')).toBeInTheDocument();
});

test('updates existing visit note when in edit mode', async () => {
  const user = userEvent.setup();
  const mockEncounter = {
    id: '123',
    uuid: '123',
    datetime: '20/03/2024',
    rawDatetime: '2024-03-20T10:00:00.000Z',
    obs: [
      {
        concept: { uuid: '162169AAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' },
        value: 'Existing clinical note',
      },
    ],
    diagnoses: [
      {
        uuid: '456',
        diagnosis: {
          coded: {
            uuid: '789',
            display: 'Diabetes Mellitus',
            conceptMappings: [
              {
                conceptReferenceTerm: {
                  code: 'E14.9',
                  conceptSource: { name: 'ICD-10' },
                },
              },
            ],
          },
        },
        certainty: 'PROVISIONAL',
        rank: 1,
        display: 'Diabetes Mellitus',
      },
    ],
  };

  const updatePayload = {
    encounterProviders: [
      {
        encounterRole: ConfigMock.visitNoteConfig.clinicianEncounterRole,
        provider: mockSessionDataResponse.data.currentProvider.uuid,
      },
    ],
    encounterType: ConfigMock.visitNoteConfig.encounterTypeUuid,
    form: ConfigMock.visitNoteConfig.formConceptUuid,
    location: 'operational-location-uuid',
    obs: expect.arrayContaining([
      expect.objectContaining({
        concept: { display: '', uuid: '162169AAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' },
        value: 'Updated clinical note',
      }),
      expect.objectContaining({
        concept: {
          display: '',
          uuid: ConfigMock.visitNoteConfig.diagnosisTypeConceptUuid,
        },
        formFieldNamespace: 'visit-notes',
        formFieldPath: 'tipo-dx-789',
        value: ConfigMock.visitNoteConfig.diagnosisTypePresuntivoUuid,
      }),
    ]),
    patient: mockPatient.id,
  };

  mockFetchDiagnosisConceptsByName.mockResolvedValue(diagnosisSearchResponse.results);
  mockUpdateVisitNote.mockResolvedValueOnce({
    status: 200,
    body: 'Visit note updated',
  } as unknown as Awaited<ReturnType<typeof updateVisitNote>>);

  renderVisitNotesForm({
    formContext: 'editing',
    encounter: mockEncounter as unknown as EditableVisitNoteEncounter,
  });

  // Update clinical note
  const clinicalNote = screen.getByRole('textbox', {
    name: /Additional notes/i,
  });
  await user.clear(clinicalNote);
  await user.type(clinicalNote, 'Updated clinical note');
  expect(clinicalNote).toHaveValue('Updated clinical note');

  // Submit form
  const submitButton = screen.getByRole('button', { name: /Save and close/i });
  await selectCodigoPrestacional(user);
  await user.click(submitButton);

  expect(mockUpdateVisitNote).toHaveBeenCalledWith(
    expect.any(AbortController),
    mockEncounter.id,
    expect.objectContaining(updatePayload),
  );
  expect(mockUpdateVisitNote.mock.calls[0][2]).not.toHaveProperty('visit');
});

test('keeps saved outpatient diagnoses valid when editing only the note', async () => {
  const user = userEvent.setup();
  const config = getMockConfig();
  mockUseConfig.mockReturnValue(config);
  mockUpdateVisitNote.mockResolvedValue({ status: 200 } as Awaited<ReturnType<typeof updateVisitNote>>);
  const encounter = {
    id: 'synthetic-encounter',
    uuid: 'synthetic-encounter',
    rawDatetime: '2026-09-23T10:00:00.000Z',
    obs: [
      { concept: { uuid: config.visitNoteConfig.encounterNoteTextConceptUuid }, value: 'Original note' },
      {
        concept: { uuid: config.visitNoteConfig.codigoPrestacionalConceptUuid },
        formFieldPath: 'codigo-prestacional',
        value: { uuid: 'synthetic-service-code', display: 'Synthetic service' },
      },
    ],
    diagnoses: [
      {
        uuid: 'synthetic-encounter-diagnosis',
        diagnosis: { coded: { uuid: '789', display: 'Diabetes Mellitus' } },
        certainty: 'CONFIRMED',
        rank: 1,
        display: 'Diabetes Mellitus',
      },
    ],
  };

  renderVisitNotesForm(
    { formContext: 'editing', encounter: encounter as unknown as EditableVisitNoteEncounter },
    {
      visitContext: {
        ...defaultProps.groupProps.visitContext,
        visitType: { uuid: config.visitNoteConfig.outpatientVisitTypeUuid },
      } as never,
    },
  );

  await waitFor(() => expect(mockFetchDiagnosisConceptByUuid).toHaveBeenCalledWith('789'));
  expect(screen.queryByLabelText('Next appointment')).not.toBeInTheDocument();
  const note = screen.getByRole('textbox', { name: /Additional notes/i });
  await user.clear(note);
  await user.type(note, 'Updated note');
  const save = screen.getByRole('button', { name: /Save and close/i });
  await selectCodigoPrestacional(user);
  await waitFor(() => expect(save).toBeEnabled());
  await user.click(save);

  await waitFor(() => expect(mockUpdateVisitNote).toHaveBeenCalledOnce());
  expect(mockUpdateVisitNote.mock.calls[0][2].obs).not.toEqual(
    expect.arrayContaining([
      expect.objectContaining({ concept: { uuid: config.visitNoteConfig.nextAppointmentConceptUuid } }),
    ]),
  );
});

test('handles existing diagnoses correctly when in edit mode', async () => {
  const user = userEvent.setup();
  const mockEncounter = {
    id: '123',
    uuid: '123',
    datetime: '20/03/2024',
    rawDatetime: '2024-03-20T10:00:00.000Z',
    diagnoses: [
      {
        uuid: '456',
        diagnosis: {
          coded: { uuid: '789', display: 'Diabetes Mellitus' },
        },
        certainty: 'PROVISIONAL',
        rank: 1,
        display: 'Diabetes Mellitus',
      },
    ],
  };

  mockFetchDiagnosisConceptsByName.mockResolvedValue(diagnosisSearchResponse.results);

  renderVisitNotesForm({
    formContext: 'editing',
    encounter: mockEncounter as unknown as EditableVisitNoteEncounter,
  });

  const submitButton = screen.getByRole('button', { name: /Save and close/i });
  expect(submitButton).toBeDisabled();

  // Verify existing diagnosis is displayed
  expect(screen.getByTitle('Diabetes Mellitus')).toBeInTheDocument();

  // Remove existing diagnosis
  const closeTagButton = screen.getByRole('button', { name: /clear filter/i });
  await user.click(closeTagButton);

  // Verify no diagnoses are selected
  expect(screen.getByText(/No diagnosis selected — Enter a diagnosis above/i)).toBeInTheDocument();
  expect(submitButton).toBeEnabled();

  // Add new diagnosis
  const searchBox = screen.getByPlaceholderText('Choose a primary diagnosis');
  await user.type(searchBox, 'Diabetes Mellitus');
  const [targetSearchResult] = await screen.findAllByRole('button', {
    name: /Diabetes Mellitus/i,
  });
  await user.click(targetSearchResult);

  // Verify new diagnosis is displayed
  expect(screen.getByTitle('E14.9 - Diabetes Mellitus')).toBeInTheDocument();
});

test('enables saving when only the diagnosis type changes', async () => {
  const user = userEvent.setup();
  const mockEncounter = {
    id: '123',
    uuid: '123',
    datetime: '20/03/2024',
    rawDatetime: '2024-03-20T10:00:00.000Z',
    diagnoses: [
      {
        uuid: '456',
        diagnosis: {
          coded: { uuid: '789', display: 'Diabetes Mellitus' },
        },
        certainty: 'PROVISIONAL',
        rank: 1,
        display: 'Diabetes Mellitus',
      },
    ],
  };

  renderVisitNotesForm({
    formContext: 'editing',
    encounter: mockEncounter as unknown as EditableVisitNoteEncounter,
  });

  const submitButton = screen.getByRole('button', { name: /Save and close/i });
  expect(submitButton).toBeDisabled();

  await user.click(screen.getByRole('radio', { name: /D - Definitivo/i }));

  expect(submitButton).toBeEnabled();
});

test('allows saving visit note without primary diagnosis when isPrimaryDiagnosisRequired is false', async () => {
  const user = userEvent.setup();

  mockUseConfig.mockReturnValue(getMockConfig({ isPrimaryDiagnosisRequired: false }));

  const successPayload = {
    encounterProviders: expect.arrayContaining([
      {
        encounterRole: ConfigMock.visitNoteConfig.clinicianEncounterRole,
        provider: mockSessionDataResponse.data.currentProvider.uuid,
      },
    ]),
    encounterType: ConfigMock.visitNoteConfig.encounterTypeUuid,
    form: ConfigMock.visitNoteConfig.formConceptUuid,
    location: 'operational-location-uuid',
    obs: expect.arrayContaining([
      {
        concept: { display: '', uuid: '162169AAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' },
        value: 'Clinical note without diagnosis',
      },
    ]),
    patient: mockPatient.id,
  };

  mockSaveCanonicalVisitNote.mockResolvedValueOnce({
    status: 201,
    body: 'Visit note created',
  } as unknown as Awaited<ReturnType<typeof saveCanonicalVisitNote>>);
  mockFetchDiagnosisConceptsByName.mockResolvedValue(diagnosisSearchResponse.results);

  renderVisitNotesForm();

  const clinicalNote = screen.getByRole('textbox', {
    name: /Additional notes/i,
  });
  await user.clear(clinicalNote);
  await user.type(clinicalNote, 'Clinical note without diagnosis');
  expect(clinicalNote).toHaveValue('Clinical note without diagnosis');

  const submitButton = screen.getByRole('button', { name: /Save and close/i });
  await selectCodigoPrestacional(user);
  await user.click(submitButton);

  // Should not show validation error for missing primary diagnosis
  expect(screen.queryByText(/choose at least one primary diagnosis/i)).not.toBeInTheDocument();

  // Should successfully save the visit note
  expect(mockSaveCanonicalVisitNote).toHaveBeenCalledTimes(1);
  expect(mockSaveCanonicalVisitNote).toHaveBeenCalledWith(
    expect.any(AbortController),
    expect.objectContaining(successPayload),
  );

  // Reset mock for other tests
  mockUseConfig.mockReturnValue(getMockConfig());
});

test('requires primary diagnosis when isPrimaryDiagnosisRequired is true', async () => {
  const user = userEvent.setup();

  mockUseConfig.mockReturnValue(getMockConfig({ isPrimaryDiagnosisRequired: true }));

  mockFetchDiagnosisConceptsByName.mockResolvedValue(diagnosisSearchResponse.results);

  renderVisitNotesForm();

  const clinicalNote = screen.getByRole('textbox', {
    name: /Additional notes/i,
  });
  await user.clear(clinicalNote);
  await user.type(clinicalNote, 'Clinical note without diagnosis');

  const submitButton = screen.getByRole('button', { name: /save and close/i });
  await user.click(submitButton);

  // Should show validation error for missing primary diagnosis
  expect(screen.getByText(/choose at least one primary diagnosis/i)).toBeInTheDocument();

  // Should not attempt to save
  expect(mockSaveCanonicalVisitNote).not.toHaveBeenCalled();

  // Reset mock for other tests
  mockUseConfig.mockReturnValue(getMockConfig());
});

describe('images of the visit note', () => {
  /** Opens the image window and confirms these files, as the attachments app does. */
  async function addImages(user: ReturnType<typeof userEvent.setup>, ...fileNames: Array<string>) {
    await user.click(screen.getByRole('button', { name: /add image/i }));
    const props = vi.mocked(showModal).mock.lastCall?.[1] as { onFilesReady: (files: Array<UploadedFile>) => void };
    act(() =>
      props.onFilesReady(
        fileNames.map((fileName) => ({
          base64Content: 'data:image/png;base64,c3ludGhldGlj',
          file: new File(['synthetic'], fileName),
          fileDescription: '',
          fileName,
          fileType: 'image',
        })),
      ),
    );
  }
  const saveButton = () => screen.getByRole('button', { name: /save and close/i });

  it('keeps every image that was added and removes only the chosen one', async () => {
    const user = userEvent.setup();
    renderVisitNotesForm();

    await addImages(user, 'first.png', 'second.png');
    await addImages(user, 'third.png');
    await user.click(screen.getByRole('button', { name: 'Remove image: second.png' }));

    expect(screen.getByRole('img', { name: 'first.png' })).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: 'second.png' })).not.toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'third.png' })).toBeInTheDocument();
  });

  it('counts an image as a change that has not been saved', async () => {
    const user = userEvent.setup();
    renderVisitNotesForm();
    expect(saveButton()).toBeDisabled();

    await addImages(user, 'first.png');
    expect(saveButton()).toBeEnabled();
    await user.click(screen.getByRole('button', { name: 'Remove image: first.png' }));

    expect(saveButton()).toBeDisabled();
  });

  it('saves the note and names the images that were not saved', async () => {
    const user = userEvent.setup();
    mockUseConfig.mockReturnValue(getMockConfig({ isPrimaryDiagnosisRequired: false }));
    mockSaveCanonicalVisitNote.mockResolvedValueOnce({
      status: 201,
      data: { uuid: 'created' },
    } as Awaited<ReturnType<typeof saveCanonicalVisitNote>>);
    vi.mocked(createAttachment).mockImplementation(async (_, { fileName }) => {
      if (fileName === 'second.png') {
        throw new Error('private backend detail');
      }
      return {} as Awaited<ReturnType<typeof createAttachment>>;
    });
    renderVisitNotesForm();

    await addImages(user, 'first.png', 'second.png', 'third.png');
    await selectCodigoPrestacional(user);
    await user.click(saveButton());

    await waitFor(() => expect(createAttachment).toHaveBeenCalledTimes(3));
    await waitFor(() =>
      expect(mockShowSnackbar).toHaveBeenCalledWith(
        expect.objectContaining({
          kind: 'warning',
          subtitle: expect.stringMatching(/^These images were not saved: second\.png\./),
        }),
      ),
    );
  });
});
