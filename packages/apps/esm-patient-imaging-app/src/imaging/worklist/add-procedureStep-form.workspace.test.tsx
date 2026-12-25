import { showSnackbar, useSession } from '@openmrs/esm-framework';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { mockPatientUuid, mockRequest } from '../../../test-utils/imaging';
import * as api from '../../api';
import { useImagingAccess } from '../utils/use-imaging-access';
import AddNewProcedureStepWorkspace, {
  type AddNewProcedureStepWorkspaceProps,
} from './add-procedureStep-form.workspace';

vi.mock('../../api');
vi.mock('../utils/use-imaging-access', () => ({ useImagingAccess: vi.fn() }));

const defaultProps: AddNewProcedureStepWorkspaceProps = {
  patientUuid: mockPatientUuid,
  request: mockRequest,
  closeWorkspace: vi.fn(),
  closeWorkspaceWithSavedChanges: vi.fn(),
  promptBeforeClosing: vi.fn(),
  setTitle: vi.fn(),
};

const fill = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

/** The date, the exam and the responsible professional are suggested by the form. */
function fillRequiredFields() {
  fill('Type of exam', 'DX');
  fill('Time', '14:30');
  fill('Device code (AE Title)', 'SYNTHETIC_AE');
}

const save = () => fireEvent.click(screen.getByRole('button', { name: 'Save and Close' }));

describe('AddNewProcedureStepWorkspace', () => {
  beforeEach(() => {
    vi.mocked(useImagingAccess).mockReturnValue({ canWrite: true, isOnline: true });
    vi.mocked(useSession).mockReturnValue({
      authenticated: true,
      sessionId: 'synthetic-session',
      user: { person: { display: 'Synthetic radiographer' } },
    } as ReturnType<typeof useSession>);
    vi.mocked(api.saveRequestProcedureStep).mockReset();
    vi.mocked(api.saveRequestProcedureStep).mockResolvedValue({} as never);
    vi.mocked(api.useProcedureStep).mockReturnValue({ mutate: vi.fn() } as never);
    vi.mocked(api.useRequestsByPatient).mockReturnValue({ mutate: vi.fn() } as never);
  });

  it('schedules the requested exam with the data that the form already knows', async () => {
    render(<AddNewProcedureStepWorkspace {...defaultProps} />);
    fillRequiredFields();
    fireEvent.change(screen.getByTestId('stepStartDate'), { target: { value: '2030-09-04' } });
    save();
    await waitFor(() =>
      expect(api.saveRequestProcedureStep).toHaveBeenCalledWith(
        {
          aetTitle: 'SYNTHETIC_AE',
          modality: 'DX',
          procedureStepLocation: null,
          requestedProcedureDescription: 'Knee X-ray',
          requestId: mockRequest.id,
          scheduledPerformingPhysician: 'Synthetic radiographer',
          stationName: null,
          stepStartDate: '20300904',
          stepStartTime: '143000',
        },
        mockRequest.id,
        expect.any(AbortController),
      ),
    );
    await waitFor(() => expect(defaultProps.closeWorkspaceWithSavedChanges).toHaveBeenCalledTimes(1));
    expect(showSnackbar).toHaveBeenCalledWith(expect.objectContaining({ kind: 'success', title: 'Exam scheduled' }));
  });

  it('shows which request is being scheduled', () => {
    render(<AddNewProcedureStepWorkspace {...defaultProps} />);
    expect(screen.getByText('Synthetic clinician')).toBeInTheDocument();
    expect(screen.getByText('Routine')).toBeInTheDocument();
    expect(screen.getByText('SYNTHETIC-1')).toBeInTheDocument();
  });

  it('does not suggest as the exam the requesting physician returned in its place', () => {
    const request = { ...mockRequest, requestDescription: mockRequest.requestingPhysician };
    render(<AddNewProcedureStepWorkspace {...defaultProps} request={request} />);
    expect(screen.getByLabelText('Requested exam')).toHaveValue('');
  });

  it('saves the room and the device when they are known', async () => {
    render(<AddNewProcedureStepWorkspace {...defaultProps} />);
    fillRequiredFields();
    fill('Room (optional)', 'Room 2');
    fill('Device name (optional)', 'Device 1');
    save();
    await waitFor(() =>
      expect(api.saveRequestProcedureStep).toHaveBeenCalledWith(
        expect.objectContaining({ procedureStepLocation: 'Room 2', stationName: 'Device 1' }),
        mockRequest.id,
        expect.any(AbortController),
      ),
    );
  });

  it('asks for the type of exam, the time and the device, which it cannot guess', async () => {
    render(<AddNewProcedureStepWorkspace {...defaultProps} />);
    save();
    expect(await screen.findByText('Choose the type of exam')).toBeInTheDocument();
    expect(screen.getByText('Enter the time')).toBeInTheDocument();
    expect(screen.getByText('Enter the device code')).toBeInTheDocument();
    expect(api.saveRequestProcedureStep).not.toHaveBeenCalled();
  });

  it.each(['24:00', '12:60', '1:5', ''])('rejects the time %s', async (time) => {
    render(<AddNewProcedureStepWorkspace {...defaultProps} />);
    fillRequiredFields();
    fill('Time', time);
    save();
    expect(await screen.findByText('Enter the time')).toBeInTheDocument();
    expect(api.saveRequestProcedureStep).not.toHaveBeenCalled();
  });

  it('rejects an empty date', async () => {
    render(<AddNewProcedureStepWorkspace {...defaultProps} />);
    fillRequiredFields();
    fireEvent.change(screen.getByTestId('stepStartDate'), { target: { value: 'not a date' } });
    save();
    expect(await screen.findByText('Enter the date')).toBeInTheDocument();
    expect(api.saveRequestProcedureStep).not.toHaveBeenCalled();
  });

  // The browser already stops longer texts while typing, so the form is submitted directly.
  it.each([
    ['Device code (AE Title)', 'AE-123456789012345', 'Use at most 16 characters'],
    ['Device code (AE Title)', 'AE\\INVALID', 'Do not use the \\ character'],
    ['Device code (AE Title)', 'AE-é', 'Use only letters without accents, numbers and symbols'],
    ['Requested exam', 'X'.repeat(65), 'Use at most 64 characters'],
    ['Responsible professional', 'X'.repeat(65), 'Use at most 64 characters'],
    ['Device name (optional)', 'X'.repeat(17), 'Use at most 16 characters'],
    ['Room (optional)', 'X'.repeat(17), 'Use at most 16 characters'],
  ])('rejects in %s a value that DICOM does not accept: %s', async (label, value, message) => {
    render(<AddNewProcedureStepWorkspace {...defaultProps} />);
    fillRequiredFields();
    fill(label, value);
    fireEvent.submit(screen.getByRole('button', { name: 'Save and Close' }).closest('form'));
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(api.saveRequestProcedureStep).not.toHaveBeenCalled();
  });

  it('rejects a request belonging to a different patient', async () => {
    render(<AddNewProcedureStepWorkspace {...defaultProps} patientUuid="another-synthetic-patient" />);
    fillRequiredFields();
    save();
    await waitFor(() => expect(showSnackbar).toHaveBeenCalledWith(expect.objectContaining({ kind: 'error' })));
    expect(api.saveRequestProcedureStep).not.toHaveBeenCalled();
  });

  it('releases the save control after an error and reports a safe message', async () => {
    vi.mocked(api.saveRequestProcedureStep).mockRejectedValueOnce(new Error('private backend details'));
    render(<AddNewProcedureStepWorkspace {...defaultProps} />);
    fillRequiredFields();
    save();
    await waitFor(() =>
      expect(showSnackbar).toHaveBeenCalledWith(
        expect.objectContaining({
          kind: 'error',
          subtitle: 'The operation could not be completed. Refresh and check the result before trying again.',
        }),
      ),
    );
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save and Close' })).toBeEnabled());
    expect(defaultProps.closeWorkspaceWithSavedChanges).not.toHaveBeenCalled();
  });

  it('prevents duplicate submission and ignores completion after unmount', async () => {
    let resolveSave: (value: never) => void;
    vi.mocked(api.saveRequestProcedureStep).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveSave = resolve;
        }),
    );
    const { unmount } = render(<AddNewProcedureStepWorkspace {...defaultProps} />);
    fillRequiredFields();
    const form = screen.getByRole('button', { name: 'Save and Close' }).closest('form');
    fireEvent.submit(form);
    fireEvent.submit(form);
    await waitFor(() => expect(api.saveRequestProcedureStep).toHaveBeenCalledTimes(1));
    const controller = vi.mocked(api.saveRequestProcedureStep).mock.calls[0][2];
    unmount();
    expect(controller.signal.aborted).toBe(true);
    await act(async () => resolveSave({} as never));
    expect(defaultProps.closeWorkspaceWithSavedChanges).not.toHaveBeenCalled();
    expect(showSnackbar).not.toHaveBeenCalled();
  });
});
