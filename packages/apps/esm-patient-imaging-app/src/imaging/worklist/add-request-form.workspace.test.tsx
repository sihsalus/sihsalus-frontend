import { showSnackbar, useSession } from '@openmrs/esm-framework';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { mockPatientUuid, mockServer } from '../../../test-utils/imaging';
import * as api from '../../api';
import type { OrthancConfiguration } from '../../types';
import { useImagingAccess } from '../utils/use-imaging-access';
import AddNewRequestWorkspace from './add-request-form.workspace';

vi.mock('../../api');
vi.mock('../utils/use-imaging-access', () => ({ useImagingAccess: vi.fn() }));

type ServersResponse = ReturnType<typeof api.useOrthancConfigurations>;

const secondServer: OrthancConfiguration = { id: 2, orthancBaseUrl: 'http://second-orthanc:8042' };
const closeWorkspace = vi.fn();
const closeWorkspaceWithSavedChanges = vi.fn();
const promptBeforeClosing = vi.fn();

const mockServers = (response: Partial<ServersResponse>) =>
  vi
    .mocked(api.useOrthancConfigurations)
    .mockReturnValue({ data: undefined, error: undefined, isLoading: false, ...response } as ServersResponse);

const buildForm = (patientUuid = mockPatientUuid) => (
  <AddNewRequestWorkspace
    closeWorkspace={closeWorkspace}
    closeWorkspaceWithSavedChanges={closeWorkspaceWithSavedChanges}
    patientUuid={patientUuid}
    promptBeforeClosing={promptBeforeClosing}
    setTitle={vi.fn()}
  />
);

const getExam = () => screen.getByRole('textbox', { name: 'Requested exam' });
const getRequester = () => screen.getByRole('textbox', { name: 'Requested by' });
const fill = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } });
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Save and Close' }));

describe('AddNewRequestWorkspace', () => {
  beforeEach(() => {
    vi.mocked(useImagingAccess).mockReturnValue({ canWrite: true, isOnline: true });
    vi.mocked(useSession).mockReturnValue({
      authenticated: true,
      sessionId: 'synthetic-session',
      user: { person: { display: 'Synthetic clinician' } },
    } as ReturnType<typeof useSession>);
    vi.mocked(api.useRequestsByPatient).mockReturnValue({ mutate: vi.fn() } as never);
    vi.mocked(api.saveRequestProcedure).mockReset();
    vi.mocked(api.saveRequestProcedure).mockResolvedValue({} as never);
    mockServers({ data: [mockServer] });
  });

  it('saves a request after writing only the exam', async () => {
    render(buildForm());
    fill(getExam(), ' Knee X-ray ');
    save();
    await waitFor(() =>
      expect(api.saveRequestProcedure).toHaveBeenCalledWith(
        {
          accessionNumber: expect.stringMatching(/^[A-F0-9]{16}$/),
          orthancConfiguration: mockServer,
          patientUuid: mockPatientUuid,
          priority: 'routine',
          requestDescription: 'Knee X-ray',
          requestingPhysician: 'Synthetic clinician',
        },
        mockPatientUuid,
        expect.any(AbortController),
      ),
    );
    await waitFor(() => expect(closeWorkspaceWithSavedChanges).toHaveBeenCalledTimes(1));
    expect(showSnackbar).toHaveBeenCalledWith(expect.objectContaining({ kind: 'success', title: 'Request saved' }));
  });

  it('saves the priority and the requester that the user chooses', async () => {
    render(buildForm());
    fill(getExam(), 'Head CT');
    fill(getRequester(), 'Another clinician');
    fireEvent.change(screen.getByRole('combobox', { name: 'Priority' }), { target: { value: 'stat' } });
    save();
    await waitFor(() =>
      expect(api.saveRequestProcedure).toHaveBeenCalledWith(
        expect.objectContaining({ priority: 'stat', requestingPhysician: 'Another clinician' }),
        mockPatientUuid,
        expect.any(AbortController),
      ),
    );
  });

  it('offers routine, urgent and emergency priorities', () => {
    render(buildForm());
    const options = within(screen.getByRole('combobox', { name: 'Priority' })).getAllByRole('option');
    expect(options.map(({ textContent }) => textContent)).toEqual(['Routine', 'Urgent', 'Emergency']);
  });

  it('says what is missing and does not save', async () => {
    render(buildForm());
    fill(getRequester(), '');
    save();
    expect(await screen.findByText('Enter the requested exam')).toBeInTheDocument();
    expect(screen.getByText('Enter who requests the exam')).toBeInTheDocument();
    expect(api.saveRequestProcedure).not.toHaveBeenCalled();
  });

  it('rejects the character that separates values in DICOM', async () => {
    render(buildForm());
    fill(getExam(), 'Knee\\Hip');
    save();
    expect(await screen.findByText('Do not use the \\ character')).toBeInTheDocument();
    expect(api.saveRequestProcedure).not.toHaveBeenCalled();
  });

  it('asks for the server only when there are several', async () => {
    mockServers({ data: [mockServer, secondServer] });
    render(buildForm());
    expect(screen.getByRole('button', { name: 'Technical details' })).toHaveAttribute('aria-expanded', 'true');
    fill(getExam(), 'Knee X-ray');
    save();
    expect(await screen.findByText('Select the imaging server')).toBeInTheDocument();
    expect(api.saveRequestProcedure).not.toHaveBeenCalled();

    fireEvent.change(screen.getByRole('combobox', { name: /^Imaging server/ }), { target: { value: '2' } });
    save();
    await waitFor(() =>
      expect(api.saveRequestProcedure).toHaveBeenCalledWith(
        expect.objectContaining({ orthancConfiguration: secondServer }),
        mockPatientUuid,
        expect.any(AbortController),
      ),
    );
  });

  it('keeps the technical details closed when nothing has to be chosen, and can renew the number', () => {
    render(buildForm());
    const details = screen.getByRole('button', { name: 'Technical details' });
    expect(details).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(details);
    const number = screen.getByLabelText('Request number') as HTMLInputElement;
    const generatedNumber = number.value;
    expect(generatedNumber).toMatch(/^[A-F0-9]{16}$/);
    fireEvent.click(screen.getByRole('button', { name: 'Generate number' }));
    expect(number.value).toMatch(/^[A-F0-9]{16}$/);
    expect(number.value).not.toBe(generatedNumber);
  });

  it('explains why a request cannot be saved without servers', () => {
    mockServers({ data: [] });
    render(buildForm());
    expect(screen.getByText('There is no imaging server yet. Ask support to add it.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save and Close' })).toBeDisabled();
  });

  it('distinguishes a failure loading the servers from having none', () => {
    mockServers({ error: new Error('private backend details') });
    render(buildForm());
    expect(screen.getByText('Imaging servers could not be loaded.')).toBeInTheDocument();
    expect(screen.queryByText(/There is no imaging server yet/)).not.toBeInTheDocument();
    expect(screen.queryByText(/private backend details/)).not.toBeInTheDocument();
  });

  it('reports a failed save with a safe message and lets the user try again', async () => {
    vi.mocked(api.saveRequestProcedure).mockRejectedValueOnce(new Error('private backend details'));
    render(buildForm());
    fill(getExam(), 'Knee X-ray');
    save();
    await waitFor(() =>
      expect(showSnackbar).toHaveBeenCalledWith(
        expect.objectContaining({
          kind: 'error',
          subtitle: 'The operation could not be completed. Refresh and check the result before trying again.',
        }),
      ),
    );
    expect(closeWorkspaceWithSavedChanges).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save and Close' })).toBeEnabled());
  });

  it('asks before discarding only what the user wrote', () => {
    render(buildForm());
    expect(promptBeforeClosing.mock.lastCall[0]()).toBe(false);
    fill(getExam(), 'Knee X-ray');
    expect(promptBeforeClosing.mock.lastCall[0]()).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
    expect(closeWorkspace).toHaveBeenCalledTimes(1);
  });

  it('starts an empty request when the patient changes', () => {
    const { rerender } = render(buildForm());
    fill(getExam(), 'Exam of the previous patient');
    rerender(buildForm('another-patient'));
    expect(getExam()).toHaveValue('');
  });
});
