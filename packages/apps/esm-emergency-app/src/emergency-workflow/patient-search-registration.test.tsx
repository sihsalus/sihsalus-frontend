import {
  getDefaultsFromConfigSchema,
  getUserFacingErrorMessage,
  showSnackbar,
  useConfig,
  useSession,
} from '@openmrs/esm-framework';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { type Config, configSchema } from '../config-schema';
import {
  generateIdentifier,
  saveEmergencyPatient,
  saveEmergencyResponsiblePerson,
} from '../resources/patient-registration.resource';
import { useNationalityConceptAnswers } from './patient-nationality.resource';
import PatientSearchRegistration from './patient-search-registration.component';
import { usePatientSearch } from './usePatientSearch';

vi.mock('../resources/patient-registration.resource', () => ({
  generateIdentifier: vi.fn(),
  saveEmergencyPatient: vi.fn(),
  saveEmergencyResponsiblePerson: vi.fn(),
}));

vi.mock('./patient-nationality.resource', () => ({
  useNationalityConceptAnswers: vi.fn(),
}));

vi.mock('./insurance-type.resource', () => ({
  useInsuranceTypeConceptAnswers: vi.fn(() => ({
    data: [
      { uuid: '97c6e901-7570-4ab8-a9c0-9cf2b0f5bc0c', display: 'SIS' },
      { uuid: 'af799b5e-313c-4352-80c4-5007dcd42f29', display: 'EsSalud' },
    ],
    error: undefined,
    isLoading: false,
  })),
}));

vi.mock('./usePatientSearch', () => ({
  usePatientSearch: vi.fn(),
}));

const mockGetUserFacingErrorMessage = vi.mocked(getUserFacingErrorMessage);
const mockUseConfig = vi.mocked(useConfig<Config>);
const mockUseNationalityConceptAnswers = vi.mocked(useNationalityConceptAnswers);
const mockUsePatientSearch = vi.mocked(usePatientSearch);
const colombiaConceptUuid = 'b4c6023d-4e90-4803-a0cf-b089994a9ba1';

const mockSaveEmergencyPatient = vi.mocked(saveEmergencyPatient);
const mockSaveResponsiblePerson = vi.mocked(saveEmergencyResponsiblePerson);

function signInWith(...privileges: Array<string>) {
  vi.mocked(useSession).mockReturnValue({
    user: { privileges: privileges.map((display) => ({ display })) },
  } as never);
}

describe('PatientSearchRegistration', () => {
  beforeEach(() => {
    mockGetUserFacingErrorMessage.mockImplementation((_error, fallback) => fallback);
    const config = getDefaultsFromConfigSchema(configSchema) as Config;
    mockUseConfig.mockReturnValue(config);
    mockUseNationalityConceptAnswers.mockReturnValue({
      data: [
        { uuid: config.patientRegistration.peruNationalityConceptUuid, display: 'Perú' },
        { uuid: colombiaConceptUuid, display: 'Colombia' },
      ],
      error: undefined,
      isLoading: false,
    });
    mockUsePatientSearch.mockReturnValue({
      data: null,
      isLoading: false,
      fetchError: undefined,
      hasMore: false,
      isValidating: false,
      setPage: vi.fn(),
      currentPage: 0,
      totalResults: 0,
    });
    vi.mocked(generateIdentifier).mockResolvedValue({ data: { identifier: '10045' } } as never);
    mockSaveEmergencyPatient.mockResolvedValue({ data: { uuid: 'patient-uuid' } } as never);
    mockSaveResponsiblePerson.mockResolvedValue(undefined);
    signInWith('Add People', 'Add Relationships');
  });

  // El tipeo tecla a tecla (8 dígitos + combobox) supera el timeout por defecto
  // cuando la suite corre en paralelo bajo carga; sin delay entre eventos y con
  // margen explícito el test deja de ser flaky sin perder la lógica por tecla.
  it('assigns, clears, and then allows manually selecting nationality as DNI completeness changes', async () => {
    const user = userEvent.setup({ delay: null });
    render(<PatientSearchRegistration onPatientQueued={vi.fn()} />);

    await user.click(screen.getByRole('button', { name: 'Registrar nuevo paciente' }));

    const identifier = screen.getByRole('textbox', { name: /Documento de identidad \(opcional\)/u });
    const nationality = screen.getByRole('combobox', { name: 'Nacionalidad' });

    await user.type(identifier, '12345678');

    await waitFor(() => expect(nationality).toHaveValue('Perú'));
    expect(nationality).toBeDisabled();

    await user.type(identifier, '{Backspace}');

    await waitFor(() => expect(nationality).toHaveValue(''));
    expect(nationality).toBeEnabled();

    await user.click(screen.getByRole('button', { name: 'Open' }));
    await user.click(await screen.findByText('Colombia'));

    await waitFor(() => expect(nationality).toHaveValue('Colombia'));
  }, 15_000);

  async function registerUnidentifiedPatient(user: ReturnType<typeof userEvent.setup>) {
    await user.click(screen.getByRole('button', { name: 'Sin identificar o sin poder comunicarse' }));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Sexo *' }), 'Masculino');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Condición de comunicación *' }), 'Inconsciente');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Tipo de responsable *' }), 'Madre');
    await user.type(screen.getByRole('textbox', { name: 'Nombre completo *' }), 'Rosa Quispe');
    await user.click(screen.getByRole('button', { name: 'Registrar paciente' }));
  }

  it('registers an unidentified patient and links the responsible person', async () => {
    const user = userEvent.setup({ delay: null });
    render(<PatientSearchRegistration onPatientQueued={vi.fn()} />);

    await registerUnidentifiedPatient(user);

    await waitFor(() => expect(mockSaveResponsiblePerson).toHaveBeenCalledTimes(1));
    expect(mockSaveResponsiblePerson).toHaveBeenCalledWith('patient-uuid', {
      person: { names: [{ givenName: 'Rosa', familyName: 'Quispe', preferred: true }], gender: 'F' },
      relationshipTypeUuid: 'e6be4def-dbc8-462a-8714-53da66903cb8',
    });
    const { identifiers, person } = mockSaveEmergencyPatient.mock.calls[0][0];
    expect(identifiers.map(({ identifier }) => identifier)).toEqual(['10045']);
    expect(person).toMatchObject({
      names: [{ givenName: 'DESCONOCIDO', familyName: '(10045)' }],
      gender: 'M',
    });
    expect(person).not.toHaveProperty('addresses');
  }, 15_000);

  it('names the new patient the way the list of emergency will', async () => {
    mockSaveEmergencyPatient.mockResolvedValue({
      data: {
        uuid: 'patient-uuid',
        display: '10045 - DESCONOCIDO (10045)',
        identifiers: [{ identifier: '10045', identifierType: { uuid: 'number', display: 'N° Historia Clínica' } }],
        person: { display: 'DESCONOCIDO (10045)' },
      },
    } as never);
    const user = userEvent.setup({ delay: null });
    render(<PatientSearchRegistration onPatientQueued={vi.fn()} />);

    await registerUnidentifiedPatient(user);

    expect(await screen.findByText('DESCONOCIDO (10045)')).toBeInTheDocument();
    expect(screen.getByText(/N° Historia Clínica 10045$/)).toBeInTheDocument();
  }, 15_000);

  async function expectResponsiblePersonInVisitNotes() {
    const onPatientQueued = vi.fn();
    const user = userEvent.setup({ delay: null });
    render(<PatientSearchRegistration onPatientQueued={onPatientQueued} />);

    await registerUnidentifiedPatient(user);
    await user.click(await screen.findByRole('radio', { name: /^Emergencia/ }));
    await user.click(screen.getByRole('button', { name: 'Enviar a atención inmediata' }));

    expect(onPatientQueued).toHaveBeenCalledWith(
      'patient-uuid',
      expect.objectContaining({
        emergencyRegistrationContext: expect.objectContaining({
          administrativeNotes: 'Responsable: Rosa Quispe, Madre',
        }),
      }),
      'emergency',
    );
  }

  it('keeps the responsible person in the visit notes when they cannot be saved', async () => {
    mockSaveResponsiblePerson.mockRejectedValue(new Error('Server error'));

    await expectResponsiblePersonInVisitNotes();

    expect(vi.mocked(showSnackbar)).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'warning', title: 'No se pudo registrar al responsable' }),
    );
  }, 15_000);

  it('does not create a loose person when the profile cannot link them', async () => {
    signInWith('Add People');

    await expectResponsiblePersonInVisitNotes();

    expect(mockSaveResponsiblePerson).not.toHaveBeenCalled();
    expect(vi.mocked(showSnackbar)).not.toHaveBeenCalledWith(expect.objectContaining({ kind: 'warning' }));
  }, 15_000);

  it('does not choose for the professional whether the patient can wait', async () => {
    const onPatientQueued = vi.fn();
    const user = userEvent.setup({ delay: null });
    render(<PatientSearchRegistration onPatientQueued={onPatientQueued} />);
    await registerUnidentifiedPatient(user);

    await user.click(await screen.findByRole('button', { name: 'Registrar ingreso' }));

    expect(screen.getByText('Elija una opción.')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /^Emergencia/ })).toHaveFocus();
    expect(onPatientQueued).not.toHaveBeenCalled();

    await user.click(screen.getByRole('radio', { name: /^Urgencia/ }));
    expect(screen.queryByText('Elija una opción.')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Enviar a cola de triaje' }));

    expect(onPatientQueued).toHaveBeenCalledWith('patient-uuid', expect.anything(), 'urgency');
  }, 15_000);

  it('says who can register the patient when the profile cannot', async () => {
    mockGetUserFacingErrorMessage.mockImplementation(
      (error, fallback, options) => options?.statusMessages?.[(error as { status?: number }).status] ?? fallback,
    );
    vi.mocked(generateIdentifier).mockRejectedValue(Object.assign(new Error('synthetic failure'), { status: 403 }));
    const user = userEvent.setup({ delay: null });
    render(<PatientSearchRegistration onPatientQueued={vi.fn()} />);

    await registerUnidentifiedPatient(user);

    await waitFor(() =>
      expect(vi.mocked(showSnackbar)).toHaveBeenCalledWith({
        title: 'Error al registrar paciente',
        subtitle: 'Su perfil no puede registrar pacientes nuevos. Pida a Admisión que lo registre.',
        kind: 'error',
      }),
    );
    expect(mockSaveEmergencyPatient).not.toHaveBeenCalled();
  }, 15_000);

  it('asks for no name when the patient arrived alone', async () => {
    const user = userEvent.setup({ delay: null });
    render(<PatientSearchRegistration onPatientQueued={vi.fn()} />);

    await user.click(screen.getByRole('button', { name: 'Sin identificar o sin poder comunicarse' }));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Tipo de responsable *' }), 'Llegó sin acompañante');

    expect(screen.queryByRole('textbox', { name: 'Nombre completo *' })).not.toBeInTheDocument();
  });

  it('gives back what was typed when the name was marked as unknown by mistake', async () => {
    const user = userEvent.setup({ delay: null });
    render(<PatientSearchRegistration onPatientQueued={vi.fn()} />);

    await user.click(screen.getByRole('button', { name: 'Registrar nuevo paciente' }));
    await user.type(screen.getByRole('textbox', { name: 'Primer Nombre *' }), 'Ada');
    await user.click(screen.getByRole('tab', { name: 'No' }));

    expect(screen.queryByRole('textbox', { name: 'Primer Nombre *' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Sí' }));

    expect(screen.getByRole('textbox', { name: 'Primer Nombre *' })).toHaveValue('Ada');
  }, 15_000);
});
