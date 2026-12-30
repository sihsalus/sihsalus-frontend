import {
  ExtensionSlot,
  type FetchResponse,
  openmrsFetch,
  showSnackbar,
  usePatient,
  useSession,
} from '@openmrs/esm-framework';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithSwr } from 'test-utils';

import CaseManagementForm from './case-management.workspace';
import EndRelationshipWorkspace from './case-management-workspace.component';

const nurse = { uuid: 'nurse-person', display: 'Rosa Quispe' };
const followUpTypes = [
  { uuid: 'agent-type', displayAIsToB: 'Agente Comunitario', displayBIsToA: 'Paciente' },
  { uuid: 'mother-type', displayAIsToB: 'Madre', displayBIsToA: 'Hijo' },
  { uuid: 'doctor-type', displayAIsToB: 'Doctor', displayBIsToA: 'Paciente' },
];
const managers = [
  { uuid: 'provider-1', display: '4410 - Pedro Ramos', person: { uuid: 'agent-person', display: 'Pedro Ramos' } },
  { uuid: 'provider-2', display: 'laboratory analyzer', person: null },
];
const patient = { id: 'patient-uuid', name: [{ given: ['Carmen'], family: 'Huaman' }] } as fhir.Patient;

const workspace = {
  closeWorkspace: vi.fn(),
  closeWorkspaceWithSavedChanges: vi.fn(),
  promptBeforeClosing: vi.fn(),
  setTitle: vi.fn(),
};

const posts = () => vi.mocked(openmrsFetch).mock.calls.filter(([, options]) => options?.method === 'POST');

function mockServer({ types = followUpTypes, onSave = () => Promise.resolve({} as FetchResponse) } = {}) {
  vi.mocked(openmrsFetch).mockImplementation((url, options) => {
    if (options?.method === 'POST') {
      return onSave();
    }
    const results = String(url).includes('/relationshiptype')
      ? types
      : String(url).includes('/provider')
        ? managers
        : [];
    return Promise.resolve({ data: { results } } as FetchResponse);
  });
}

beforeEach(() => {
  vi.mocked(openmrsFetch).mockReset();
  vi.mocked(useSession).mockReturnValue({ user: { person: nurse, privileges: [] } } as unknown as ReturnType<
    typeof useSession
  >);
  vi.mocked(usePatient).mockReturnValue({ error: null, isLoading: false, patient, patientUuid: patient.id });
  vi.mocked(ExtensionSlot).mockImplementation(({ state }) => (
    <button onClick={() => (state.selectPatientAction as (uuid: string) => void)(patient.id)} type="button">
      Pick Carmen Huaman
    </button>
  ));
});

describe('adding a follow-up', () => {
  it('saves it for the chosen patient under the signed-in person', async () => {
    mockServer();
    renderWithSwr(<CaseManagementForm {...workspace} />);

    await userEvent.click(screen.getByRole('button', { name: 'Pick Carmen Huaman' }));
    expect(screen.getByText('Carmen Huaman')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Follow-up owner' })).toHaveValue('Rosa Quispe');

    const role = screen.getByRole('combobox', { name: 'Role of the follow-up owner' });
    await waitFor(() => expect(role).toBeEnabled());
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
      'Select the role',
      'Agente Comunitario',
      'Doctor',
    ]);
    await userEvent.selectOptions(role, 'Agente Comunitario');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(workspace.closeWorkspaceWithSavedChanges).toHaveBeenCalledOnce());
    expect(posts()).toEqual([
      [
        '/ws/rest/v1/relationship',
        expect.objectContaining({
          body: {
            personA: 'nurse-person',
            personB: 'patient-uuid',
            relationshipType: 'agent-type',
            startDate: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
          },
        }),
      ],
    ]);
  });

  it('says what is missing and lets the patient be changed', async () => {
    mockServer();
    renderWithSwr(<CaseManagementForm {...workspace} />);

    const save = screen.getByRole('button', { name: 'Save' });
    await waitFor(() => expect(save).toBeEnabled());
    await userEvent.click(save);
    expect(await screen.findByText('Select a patient')).toHaveAttribute('role', 'alert');
    expect(screen.getAllByText('Select the role').length).toBeGreaterThan(1);
    expect(posts()).toEqual([]);

    await userEvent.click(screen.getByRole('button', { name: 'Pick Carmen Huaman' }));
    expect(screen.queryByText('Select a patient')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Change patient' }));
    expect(screen.getByRole('button', { name: 'Pick Carmen Huaman' })).toBeInTheDocument();
  });

  it('keeps what was filled in when it could not be saved', async () => {
    mockServer({ onSave: () => Promise.reject(new Error('synthetic failure')) });
    renderWithSwr(<CaseManagementForm {...workspace} />);

    await userEvent.click(screen.getByRole('button', { name: 'Pick Carmen Huaman' }));
    const role = screen.getByRole('combobox', { name: 'Role of the follow-up owner' });
    await waitFor(() => expect(role).toBeEnabled());
    await userEvent.selectOptions(role, 'Doctor');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(showSnackbar).toHaveBeenCalledWith(
        expect.objectContaining({ kind: 'error', title: 'The follow-up was not saved' }),
      ),
    );
    expect(workspace.closeWorkspaceWithSavedChanges).not.toHaveBeenCalled();
    expect(role).toHaveValue('doctor-type');
  });

  it('says that the roles are not configured', async () => {
    mockServer({ types: [followUpTypes[1]] });
    renderWithSwr(<CaseManagementForm {...workspace} />);

    expect(
      await screen.findByText('No role is configured for follow-ups. Contact the administrator.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });
});

it('closes the follow-up of the patient it names', async () => {
  mockServer();
  renderWithSwr(
    <EndRelationshipWorkspace
      {...workspace}
      patientName="Carmen Huaman"
      relationshipUuid="case-uuid"
      startDate="2026-12-01T12:00:00.000+0000"
    />,
  );

  expect(screen.getByText('Carmen Huaman')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Close follow-up' }));

  await waitFor(() => expect(workspace.closeWorkspaceWithSavedChanges).toHaveBeenCalledOnce());
  expect(posts()).toEqual([
    [
      '/ws/rest/v1/relationship/case-uuid',
      expect.objectContaining({ body: { endDate: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/) } }),
    ],
  ]);
});
