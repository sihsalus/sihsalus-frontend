import { showModal } from '@openmrs/esm-framework';
import { render, screen, within } from '@testing-library/react';
import { chooseFromRowMenu, mockRequest, mockStep, openRowMenu } from '../../../test-utils/imaging';
import * as api from '../../api';
import type { RequestProcedureStep } from '../../types';
import { procedureSteptDeleteConfirmationDialog, updateProcedureStepStatusDialog } from '../constants';
import { useImagingAccess } from '../utils/use-imaging-access';
import ProcedureStepList from './procedure-step-list.component';

vi.mock('../../api');
vi.mock('../utils/use-imaging-access', () => ({ useImagingAccess: vi.fn() }));

type StepsResponse = ReturnType<typeof api.useProcedureStep>;

const mutate = vi.fn();
const stepMenu = /^More options: Digital radiography, 30-Aug-2025/;

const mockResponse = (response: Partial<StepsResponse>) =>
  vi
    .mocked(api.useProcedureStep)
    .mockReturnValue({ data: undefined, error: undefined, isLoading: false, mutate, ...response } as StepsResponse);

const renderSteps = (steps: Array<RequestProcedureStep>) => {
  mockResponse({ data: steps });
  return render(<ProcedureStepList requestProcedure={mockRequest} />);
};

describe('ProcedureStepList', () => {
  beforeEach(() => {
    vi.mocked(useImagingAccess).mockReturnValue({ canWrite: true, isOnline: true });
  });

  it('shows when, where and with whom each exam is scheduled, in order', () => {
    renderSteps([
      { ...mockStep, id: 8, stepStartDate: '20250831', modality: 'US', requestedProcedureDescription: 'Later exam' },
      mockStep,
    ]);
    const steps = screen.getAllByRole('listitem');
    expect(within(steps[0]).getByText('30-Aug-2025, 02:30 PM')).toBeInTheDocument();
    expect(within(steps[0]).getByText('Scheduled')).toBeInTheDocument();
    expect(within(steps[0]).getByText('Knee X-ray, two views')).toBeInTheDocument();
    expect(within(steps[0]).getByText('Digital radiography')).toBeInTheDocument();
    expect(within(steps[0]).getByText('Synthetic radiographer')).toBeInTheDocument();
    expect(within(steps[0]).getByText('Room 2')).toBeInTheDocument();
    expect(within(steps[0]).getByText('Device 1')).toBeInTheDocument();
    expect(within(steps[1]).getByText('Later exam')).toBeInTheDocument();
    expect(within(steps[1]).getByText('Ultrasound')).toBeInTheDocument();
    expect(api.useProcedureStep).toHaveBeenCalledWith(mockRequest.id);
  });

  it('shows the code of a device that has no name', () => {
    renderSteps([{ ...mockStep, stationName: undefined, procedureStepLocation: undefined }]);
    expect(screen.getByText('SYNTHETIC_AE')).toBeInTheDocument();
    expect(screen.queryByText('Room')).not.toBeInTheDocument();
  });

  it.each([
    ['Mark as performed', 'completed'],
    ['Mark as not performed', 'rejected'],
  ])('asks for confirmation: %s', (itemText, status) => {
    renderSteps([mockStep]);
    chooseFromRowMenu(stepMenu, itemText);
    expect(showModal).toHaveBeenCalledWith(
      updateProcedureStepStatusDialog,
      expect.objectContaining({ mutateSteps: mutate, status, stepId: mockStep.id }),
    );
  });

  it('asks for confirmation before deleting an exam from the schedule', () => {
    renderSteps([mockStep]);
    chooseFromRowMenu(stepMenu, 'Delete from schedule');
    expect(showModal).toHaveBeenCalledWith(
      procedureSteptDeleteConfirmationDialog,
      expect.objectContaining({ requestId: mockRequest.id, stepId: mockStep.id }),
    );
  });

  it.each([
    ['completed', 'Performed'],
    ['rejected', 'Not performed'],
  ])('does not offer to change the result of a %s exam', (performedProcedureStepStatus, label) => {
    renderSteps([{ ...mockStep, performedProcedureStepStatus }]);
    expect(screen.getByText(label)).toBeInTheDocument();
    openRowMenu(stepMenu);
    expect(screen.getByText('Delete from schedule')).toBeInTheDocument();
    expect(screen.queryByText('Mark as performed')).not.toBeInTheDocument();
    expect(screen.queryByText('Mark as not performed')).not.toBeInTheDocument();
  });

  it('shows the schedule to a read-only user without actions', () => {
    vi.mocked(useImagingAccess).mockReturnValue({ canWrite: false, isOnline: true });
    renderSteps([mockStep]);
    expect(screen.getByText('Knee X-ray, two views')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('distinguishes loading, an exam without schedule and a read error', () => {
    const list = <ProcedureStepList requestProcedure={mockRequest} />;
    mockResponse({ isLoading: true });
    const { rerender } = render(list);
    expect(screen.getByText('Loading schedule...')).toBeInTheDocument();

    mockResponse({ data: [] });
    rerender(<div>{list}</div>);
    expect(screen.getByText('This exam has not been scheduled yet.')).toBeInTheDocument();

    mockResponse({ data: [], error: new Error('backend-failed') });
    rerender(<section>{list}</section>);
    expect(screen.getByRole('heading', { name: 'Schedule' })).toBeInTheDocument();
    expect(screen.queryByText('This exam has not been scheduled yet.')).not.toBeInTheDocument();
    expect(screen.queryByText(/backend-failed/)).not.toBeInTheDocument();
  });
});
