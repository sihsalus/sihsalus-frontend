import { showSnackbar } from '@openmrs/esm-framework';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Mock } from 'vitest';
import { updateProcedureStepStatus } from '../../api';
import UpdateProcedureStepStatusModal from './update-procedureStep-status.modal';

vi.mock('../../api', () => ({
  updateProcedureStepStatus: vi.fn(),
}));

describe('UpdateProcedureStepStatusModal', () => {
  const closeMock = vi.fn();
  const stepId = 1;
  const status = 'rejected';
  const mutateStepsMock = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  test.each([
    ['completed', 'Mark as performed', 'Confirm that the exam was performed on this patient.'],
    ['rejected', 'Mark as not performed', 'To perform the exam later, you will have to schedule it again.'],
  ] as const)('explains and saves the status %s', async (newStatus, action, explanation) => {
    (updateProcedureStepStatus as Mock).mockResolvedValue({});
    render(
      <UpdateProcedureStepStatusModal
        closeChangeStepStatusModel={closeMock}
        stepId={stepId}
        status={newStatus}
        mutateSteps={mutateStepsMock}
      />,
    );

    expect(screen.getByRole('heading', { name: action })).toBeInTheDocument();
    expect(screen.getByText(explanation)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: action }));
    await waitFor(() =>
      expect(updateProcedureStepStatus).toHaveBeenCalledWith(newStatus, stepId, expect.any(AbortController)),
    );
    await waitFor(() => expect(mutateStepsMock).toHaveBeenCalledTimes(1));
  });

  test('clicking Cancel calls closeChangeStepStatusModel', () => {
    render(
      <UpdateProcedureStepStatusModal
        closeChangeStepStatusModel={closeMock}
        stepId={stepId}
        status={status}
        mutateSteps={mutateStepsMock}
      />,
    );

    fireEvent.click(screen.getByText('Cancel'));

    expect(closeMock).toHaveBeenCalledTimes(1);
  });

  test('submitting calls updateProcedureStepStatus and shows success snackbar', async () => {
    (updateProcedureStepStatus as Mock).mockResolvedValue({});

    render(
      <UpdateProcedureStepStatusModal
        closeChangeStepStatusModel={closeMock}
        stepId={stepId}
        status={status}
        mutateSteps={mutateStepsMock}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Mark as not performed' }));

    await waitFor(() => {
      expect(updateProcedureStepStatus).toHaveBeenCalledWith(status, stepId, expect.any(AbortController));
    });
    expect(closeMock).toHaveBeenCalledTimes(1);
    expect(showSnackbar).toHaveBeenCalledWith(expect.objectContaining({ kind: 'success' }));
  });

  test('shows error snackbar on failure', async () => {
    (updateProcedureStepStatus as Mock).mockRejectedValueOnce(new Error('Update failed'));

    render(
      <UpdateProcedureStepStatusModal
        closeChangeStepStatusModel={closeMock}
        stepId={stepId}
        status={status}
        mutateSteps={mutateStepsMock}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Mark as not performed' }));

    await waitFor(() => {
      expect(showSnackbar).toHaveBeenCalledWith(
        expect.objectContaining({
          kind: 'error',
          subtitle: 'The operation could not be completed. Refresh and check the result before trying again.',
        }),
      );
    });
    expect(closeMock).not.toHaveBeenCalled();
  });
});

vi.mock('../utils/use-imaging-access', () => ({ useImagingAccess: vi.fn(() => ({ canWrite: true, isOnline: true })) }));
