import { launchWorkspace, showModal } from '@openmrs/esm-framework';
import { fireEvent, render, screen, within } from '@testing-library/react';
import {
  chooseFromRowMenu,
  mockOrigin,
  mockPatientUuid,
  mockRequest,
  mockStudy,
  openRowMenu,
} from '../../../test-utils/imaging';
import type { RequestProcedure } from '../../types';
import { addNewProcedureStepWorkspace, requestDeleteConfirmationDialog } from '../constants';
import { useImagingAccess } from '../utils/use-imaging-access';
import RequestProcedureTable from './requests-details-table.component';

vi.mock('./procedure-step-list.component', () => ({
  default: ({ requestProcedure }: { requestProcedure: { id: number } }) => (
    <div data-testid="schedule">{`Schedule of request ${requestProcedure.id}`}</div>
  ),
}));
vi.mock('../utils/use-imaging-access', () => ({ useImagingAccess: vi.fn() }));

const receivedStudy = { ...mockStudy, studyInstanceUID: mockRequest.studyInstanceUID };

const renderRequests = (requests: Array<RequestProcedure>, studies = [mockStudy]) =>
  render(<RequestProcedureTable patientUuid={mockPatientUuid} requests={requests} studies={studies} />);

/** Eleven requests, from the oldest to the newest. */
const buildRequests = (getChanges: (index: number) => Partial<RequestProcedure>) =>
  Array.from({ length: 11 }, (_, index) => ({
    ...mockRequest,
    id: index + 1,
    requestDescription: `Exam ${index + 1}`,
    ...getChanges(index),
  }));

const getTable = () => screen.getByRole('table', { name: 'Requests' });

describe('RequestProcedureTable', () => {
  beforeEach(() => {
    vi.mocked(useImagingAccess).mockReturnValue({ canWrite: true, isOnline: true });
    vi.stubGlobal('location', { origin: mockOrigin });
  });

  afterEach(() => vi.unstubAllGlobals());

  it('lists the newest request first, in words', () => {
    renderRequests([
      { ...mockRequest, id: 1, requestDescription: 'Older exam', status: 'completed', priority: 'low' },
      { ...mockRequest, id: 2, requestDescription: 'Newer exam', priority: 'stat' },
    ]);
    const rows = screen.getAllByRole('row').slice(1);
    expect(within(rows[0]).getByText('Newer exam')).toBeInTheDocument();
    expect(within(rows[0]).getByText('Emergency')).toBeInTheDocument();
    expect(within(rows[0]).getByText('To be scheduled')).toBeInTheDocument();
    expect(within(rows[0]).getByText('Synthetic clinician')).toBeInTheDocument();
    expect(within(rows[1]).getByText('Older exam')).toBeInTheDocument();
    expect(within(rows[1]).getByText('Low')).toBeInTheDocument();
    expect(within(rows[1]).getByText('Completed')).toBeInTheDocument();
  });

  it('never shows as the exam the requesting physician that the server returns in its place', () => {
    renderRequests([{ ...mockRequest, requestDescription: mockRequest.requestingPhysician }]);
    expect(screen.getByText('Request SYNTHETIC-1')).toBeInTheDocument();
    expect(screen.getAllByText('Synthetic clinician')).toHaveLength(1);
  });

  it('schedules the exam of a pending request', () => {
    renderRequests([mockRequest]);
    fireEvent.click(screen.getByRole('button', { name: 'Schedule: Knee X-ray' }));
    expect(launchWorkspace).toHaveBeenCalledWith(addNewProcedureStepWorkspace, {
      patientUuid: mockPatientUuid,
      request: mockRequest,
    });
    openRowMenu('Knee X-ray');
    expect(screen.queryByText('Schedule again')).not.toBeInTheDocument();
  });

  it('opens the images received for a request, which can be scheduled again', () => {
    renderRequests([mockRequest], [mockStudy, receivedStudy]);
    expect(screen.getByRole('link', { name: 'View images: Knee X-ray' })).toHaveAttribute(
      'href',
      `${mockOrigin}/imaging/viewer?StudyInstanceUIDs=${mockRequest.studyInstanceUID}`,
    );
    expect(screen.queryByRole('button', { name: 'Schedule: Knee X-ray' })).not.toBeInTheDocument();
    chooseFromRowMenu('Knee X-ray', 'Schedule again');
    expect(launchWorkspace).toHaveBeenCalledWith(
      addNewProcedureStepWorkspace,
      expect.objectContaining({ request: mockRequest }),
    );
  });

  it('asks for confirmation before deleting a request', () => {
    renderRequests([mockRequest]);
    chooseFromRowMenu('Knee X-ray', 'Delete request');
    expect(showModal).toHaveBeenCalledWith(
      requestDeleteConfirmationDialog,
      expect.objectContaining({ patientUuid: mockPatientUuid, requestId: mockRequest.id }),
    );
  });

  it('shows the requests to a read-only user without actions', () => {
    vi.mocked(useImagingAccess).mockReturnValue({ canWrite: false, isOnline: true });
    renderRequests([mockRequest]);
    expect(screen.getByText('Knee X-ray')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Schedule/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /More options/ })).not.toBeInTheDocument();
  });

  it('shows the schedule and the identifiers in the details', () => {
    renderRequests([mockRequest]);
    fireEvent.click(screen.getByRole('button', { name: 'Details of Knee X-ray' }));
    expect(screen.getByTestId('schedule')).toHaveTextContent('Schedule of request 1');
    expect(screen.getByText('2.25.1')).toBeInTheDocument();
  });

  it('offers filters only when the requests need more than one page', () => {
    const requests = buildRequests((index) => (index === 0 ? { status: 'completed' } : {}));
    const { rerender } = renderRequests(requests);
    fireEvent.change(screen.getByRole('combobox', { name: 'Status filter' }), { target: { value: 'completed' } });
    expect(within(getTable()).getAllByRole('row')).toHaveLength(2);
    expect(screen.getByText('Exam 1')).toBeInTheDocument();

    rerender(<RequestProcedureTable patientUuid={mockPatientUuid} requests={requests.slice(1)} />);
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(within(getTable()).getAllByRole('row')).toHaveLength(11);
  });

  it('filters the statuses of old and current requests in progress as one', () => {
    renderRequests(buildRequests((index) => ({ status: ['progress', 'In Progress'][index] ?? 'scheduled' })));
    fireEvent.change(screen.getByRole('combobox', { name: 'Status filter' }), { target: { value: 'progress' } });
    expect(within(getTable()).getAllByRole('row')).toHaveLength(3);
    expect(within(getTable()).getAllByText('In progress')).toHaveLength(2);
  });

  it('filters by the priorities in use and says when nothing matches', () => {
    renderRequests(
      buildRequests((index) => (index === 0 ? { priority: 'high', status: 'completed' } : { priority: 'routine' })),
    );
    const priorityFilter = screen.getByRole('combobox', { name: 'Priority filter' });
    expect(within(priorityFilter).getAllByRole('option')).toHaveLength(3);
    fireEvent.change(priorityFilter, { target: { value: 'high' } });
    expect(screen.getByText('Exam 1')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('combobox', { name: 'Status filter' }), { target: { value: 'scheduled' } });
    expect(screen.getByText('No request matches the filters.')).toBeInTheDocument();
  });
});
