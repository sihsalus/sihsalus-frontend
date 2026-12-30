import {
  type FetchResponse,
  formatDatetime,
  getDefaultsFromConfigSchema,
  openmrsFetch,
  showModal,
  showSnackbar,
  useConfig,
  useLayoutType,
  useOpenmrsFetchAll,
  usePatient,
  userHasAccess,
} from '@openmrs/esm-framework';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import dayjs from 'dayjs';
import { renderWithSwr } from 'test-utils';

import {
  launchPatientWorkspace,
  useLaunchWorkspaceRequiringVisit,
} from '../../../../../libs/esm-patient-common-lib/src/workspaces';
import { type ConfigObject, configSchema } from '../../config-schema';
import CaseEncounters from './case-encounters.component';

// The shared list is the real one: only what opens a form is replaced.
vi.mock('../../../../../libs/esm-patient-common-lib/src/workspaces', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  launchPatientWorkspace: vi.fn(),
  useLaunchWorkspaceRequiringVisit: vi.fn(),
}));

const homeVisit = { uuid: 'home-visit-2', name: 'CRED-023-VISITA DOMICILIARIA Y SEGUIMIENTO', published: true };
const previousHomeVisit = { ...homeVisit, uuid: 'home-visit-1', published: false };
const nutrition = { uuid: 'nutrition-1', name: 'CRED-008-SEGUIMIENTO NUTRICIONAL', published: true };
const familyPlanning = { uuid: 'planning-1', name: 'PF-002-SEGUIMIENTO PLANIFICACIÓN FAMILIAR', published: true };
const triage = { uuid: 'triage-1', name: 'TRIAJE', published: true };

const encounter = (
  uuid: string,
  form: typeof homeVisit | null,
  encounterDatetime = '2026-12-20T15:00:00.000+0000',
) => ({
  uuid,
  encounterDatetime,
  form,
  visit: { visitType: { display: 'Atención Extramural' } },
  encounterProviders: [{ provider: { person: { display: 'Rosa Quispe' } } }],
});

const launchNewForm = vi.fn();
const refresh = vi.fn();

interface Server {
  forms?: Array<typeof homeVisit>;
  encounters?: Array<ReturnType<typeof encounter>>;
  error?: Error;
  isLoading?: boolean;
}

function mockServer({
  forms = [homeVisit, previousHomeVisit, nutrition, familyPlanning, triage],
  encounters = [],
  error,
  isLoading = false,
}: Server) {
  vi.mocked(useOpenmrsFetchAll).mockImplementation(
    (url) =>
      ({
        data: error || isLoading ? undefined : String(url).includes('/form?') ? forms : encounters,
        error,
        isLoading,
        mutate: refresh,
      }) as unknown as ReturnType<typeof useOpenmrsFetchAll>,
  );
}

const mockAge = (years: number) =>
  vi.mocked(usePatient).mockReturnValue({
    patient: { birthDate: dayjs().subtract(years, 'year').subtract(1, 'month').format('YYYY-MM-DD') } as fhir.Patient,
    patientUuid: 'synthetic-patient',
    isLoading: false,
    error: null,
  });

const openMenu = async () => {
  await userEvent.click(screen.getByRole('button', { name: 'Add' }));
  return screen.getAllByRole('menuitem').map((item) => item.textContent);
};

beforeEach(() => {
  vi.mocked(openmrsFetch).mockReset();
  vi.mocked(showModal).mockReset();
  vi.mocked(useConfig<ConfigObject>).mockReturnValue(getDefaultsFromConfigSchema(configSchema));
  vi.mocked(useLayoutType).mockReturnValue('small-desktop');
  vi.mocked(useLaunchWorkspaceRequiringVisit).mockReturnValue(launchNewForm);
  vi.mocked(userHasAccess).mockReturnValue(true);
  mockAge(4);
});

it('offers the follow-up forms for the age of the patient', async () => {
  mockServer({});
  const { unmount } = renderWithSwr(<CaseEncounters patientUuid="synthetic-patient" />);

  expect(await openMenu()).toEqual(['Visita domiciliaria', 'Seguimiento nutricional']);
  await userEvent.click(screen.getByRole('menuitem', { name: 'Visita domiciliaria' }));
  expect(useLaunchWorkspaceRequiringVisit).toHaveBeenCalledWith('patient-form-entry-workspace');
  expect(launchNewForm).toHaveBeenCalledExactlyOnceWith({
    workspaceTitle: 'Visita domiciliaria',
    mutateForm: expect.any(Function),
    formInfo: {
      encounterUuid: '',
      formUuid: 'home-visit-2',
      patientUuid: 'synthetic-patient',
      visitTypeUuid: '',
      visitUuid: '',
    },
  });
  unmount();

  mockAge(30);
  renderWithSwr(<CaseEncounters patientUuid="synthetic-patient" />);
  expect(await openMenu()).toEqual(['Seguimiento de planificación familiar']);
});

it('explains that nothing can be recorded when content does not have the forms', () => {
  mockServer({ forms: [triage] });
  const { unmount } = renderWithSwr(<CaseEncounters patientUuid="synthetic-patient" />);
  expect(screen.getByText('There is no form to record this')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Add' })).not.toBeInTheDocument();
  unmount();

  vi.mocked(userHasAccess).mockReturnValue(false);
  renderWithSwr(<CaseEncounters patientUuid="synthetic-patient" />);
  expect(userHasAccess).toHaveBeenCalledWith('app:home.seguimientoCasos.editar', undefined);
  expect(screen.queryByText('There is no form to record this')).not.toBeInTheDocument();
  expect(screen.getByText('There are no follow-up encounters to display for this patient.')).toBeInTheDocument();
});

it('lists the follow-ups recorded with any version of the forms and filters them', async () => {
  mockServer({
    encounters: [
      encounter('latest', homeVisit),
      encounter('previous-version', previousHomeVisit, '2026-10-02T15:00:00.000+0000'),
      encounter('nutrition', nutrition),
      encounter('triage', triage),
      encounter('without-form', null),
    ],
  });
  renderWithSwr(<CaseEncounters patientUuid="synthetic-patient" />);

  const toggles = () => screen.getAllByRole('button', { name: /^Details of/ });
  expect(toggles()).toHaveLength(3);
  expect(screen.getAllByRole('cell', { name: /^Visita domiciliaria/ })).toHaveLength(2);
  expect(screen.queryByText('TRIAJE')).not.toBeInTheDocument();

  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Form' }), 'Seguimiento nutricional');
  expect(toggles()).toHaveLength(1);
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Form' }), 'Any');
  expect(toggles()).toHaveLength(3);
});

it('reads the details of a follow-up only when somebody opens it', async () => {
  const visitTime = '2026-12-20T15:40:00.000+0000';
  mockServer({ encounters: [encounter('latest', homeVisit)] });
  vi.mocked(openmrsFetch).mockResolvedValue({
    data: {
      obs: [
        { uuid: 'reason', display: 'Motivo: visita: Anemia', concept: { uuid: 'c1', display: 'Motivo: visita' } },
        {
          uuid: 'time',
          display: 'Hora de la visita: 2026-12-20 15:40:00',
          value: visitTime,
          concept: { uuid: 'c4', display: 'Hora de la visita' },
        },
        {
          uuid: 'group',
          display: 'Acuerdos: Sí, Hierro',
          concept: { uuid: 'c2', display: 'Acuerdos' },
          groupMembers: [
            { uuid: 'member', display: 'Recibe hierro: Sí', concept: { uuid: 'c3', display: 'Recibe hierro' } },
          ],
        },
      ],
    },
  } as FetchResponse);
  renderWithSwr(<CaseEncounters patientUuid="synthetic-patient" />);
  expect(openmrsFetch).not.toHaveBeenCalled();

  await userEvent.click(screen.getByRole('button', { name: /^Details of Visita domiciliaria/ }));
  expect(await screen.findByText('Anemia')).toBeInTheDocument();
  expect(screen.getByText('Recibe hierro')).toBeInTheDocument();
  // The text of the server has the time of the server, not the one of the hospital.
  expect(screen.getByText('Hora de la visita').nextElementSibling).toHaveTextContent(
    formatDatetime(new Date(visitTime), { noToday: true }),
  );
  expect(screen.getByText('Sí')).toBeInTheDocument();
  expect(vi.mocked(openmrsFetch).mock.calls[0][0]).toContain('/encounter/latest?');
});

it('edits a follow-up with the version of the form that recorded it', async () => {
  mockServer({ encounters: [encounter('previous-version', previousHomeVisit)] });
  vi.mocked(openmrsFetch).mockResolvedValue({ data: { obs: [] } } as FetchResponse);
  renderWithSwr(<CaseEncounters patientUuid="synthetic-patient" />);

  await userEvent.click(screen.getByRole('button', { name: /^Details of/ }));
  await userEvent.click(screen.getByRole('button', { name: 'Edit' }));
  expect(launchPatientWorkspace).toHaveBeenCalledExactlyOnceWith(
    'patient-form-entry-workspace',
    expect.objectContaining({
      formInfo: expect.objectContaining({ encounterUuid: 'previous-version', formUuid: 'home-visit-1' }),
    }),
  );
});

it('deletes a follow-up after confirming it and says when it could not', async () => {
  mockServer({ encounters: [encounter('latest', homeVisit)] });
  vi.mocked(openmrsFetch).mockResolvedValue({ data: { obs: [] } } as FetchResponse);
  renderWithSwr(<CaseEncounters patientUuid="synthetic-patient" />);
  await userEvent.click(screen.getByRole('button', { name: /^Details of/ }));

  const confirmDeletion = async () => {
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
    const [name, props] = vi.mocked(showModal).mock.lastCall;
    expect(name).toBe('delete-encounter-modal');
    expect(props.encounterTypeName).toBe('Visita domiciliaria');
    (props.onConfirmation as () => void)();
  };
  vi.mocked(showModal).mockReturnValue(vi.fn());

  vi.mocked(openmrsFetch).mockRejectedValueOnce(new Error('Synthetic failure'));
  await confirmDeletion();
  await vi.waitFor(() =>
    expect(showSnackbar).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'error', title: 'It could not be deleted' }),
    ),
  );
  expect(refresh).not.toHaveBeenCalled();

  await confirmDeletion();
  await vi.waitFor(() =>
    expect(showSnackbar).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'success', title: 'The record was deleted' }),
    ),
  );
  expect(openmrsFetch).toHaveBeenCalledWith(expect.stringMatching(/\/encounter\/latest$/), { method: 'DELETE' });
  expect(refresh).toHaveBeenCalledOnce();
});

it('tells apart loading and failing from having no follow-ups', () => {
  const emptyText = 'There are no follow-up encounters to display for this patient.';
  mockServer({ isLoading: true });
  const { unmount } = renderWithSwr(<CaseEncounters patientUuid="synthetic-patient" />);
  expect(screen.getByRole('progressbar')).toBeInTheDocument();
  expect(screen.queryByText(emptyText)).not.toBeInTheDocument();
  unmount();

  mockServer({ error: Object.assign(new Error('Synthetic private detail'), { response: { status: 500 } }) });
  renderWithSwr(<CaseEncounters patientUuid="synthetic-patient" />);
  expect(screen.getByText(/there was a problem displaying this information/i)).toBeInTheDocument();
  expect(screen.queryByText(/Synthetic private detail/)).not.toBeInTheDocument();
  expect(screen.queryByText(emptyText)).not.toBeInTheDocument();
});

it('shows ten follow-ups per page', async () => {
  mockServer({ encounters: Array.from({ length: 12 }, (_, index) => encounter(`encounter-${index}`, homeVisit)) });
  renderWithSwr(<CaseEncounters patientUuid="synthetic-patient" />);
  const table = screen.getByRole('table', { name: 'Clinical case follow-up' });
  expect(within(table).getAllByRole('button', { name: /^Details of/ })).toHaveLength(10);
  await userEvent.click(screen.getByRole('button', { name: /next page/i }));
  expect(within(table).getAllByRole('button', { name: /^Details of/ })).toHaveLength(2);
});

it('lets a reader open a follow-up without offering to change it, and says when it could not be read', async () => {
  vi.mocked(userHasAccess).mockReturnValue(false);
  mockServer({ encounters: [encounter('latest', homeVisit)] });
  vi.mocked(openmrsFetch).mockRejectedValue(new Error('Synthetic private detail'));
  renderWithSwr(<CaseEncounters patientUuid="synthetic-patient" />);

  await userEvent.click(screen.getByRole('button', { name: /^Details of Visita domiciliaria/ }));
  expect(await screen.findByRole('alert')).toHaveTextContent('The details could not be loaded');
  expect(screen.queryByText('Nothing was answered')).not.toBeInTheDocument();
  for (const name of ['Add', 'Edit', 'Delete']) {
    expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
  }
});
