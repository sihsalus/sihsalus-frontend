import { launchWorkspace2, showModal, showSnackbar } from '@openmrs/esm-framework';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { chooseFromRowMenu, mockPatientUuid } from '../../test-utils/imaging';
import { mockImagingServer, mockOrder, mockOrderUrl, signIn } from '../../test-utils/imaging-service';
import {
  clinicalChartPrivilege,
  imagingPrivilege,
  imagingReportModal,
  imagingReportWorkspace,
  imagingServiceEditPrivilege,
  imagingServicePrivilege,
  rejectExamModal,
} from '../imaging/constants';
import ExamOrdersTable from './exam-orders-table.component';
import type { ExamStage, ImagingOrder } from './imaging-orders.resource';

const examName = 'Knee X-ray, Synthetic Patient';
const performedOrder = { ...mockOrder, fulfillerStatus: 'IN_PROGRESS' };
const reportedOrder = { ...mockOrder, fulfillerStatus: 'COMPLETED' };
const rejectedOrder = { ...mockOrder, fulfillerStatus: 'DECLINED', fulfillerComment: 'The patient left' };

const renderTable = (stage: ExamStage, order: ImagingOrder) =>
  render(<ExamOrdersTable label="Exams" orders={[order]} stage={stage} />);

const getRow = () => screen.getAllByRole('row')[1];
const markAsPerformed = () => fireEvent.click(screen.getByRole('button', { name: `Mark as performed: ${examName}` }));

describe('ExamOrdersTable', () => {
  beforeEach(() => signIn(imagingServicePrivilege, imagingServiceEditPrivilege));

  it('shows who the patient is, what was asked and who asked for it', () => {
    mockImagingServer(mockOrder);
    renderTable('toPerform', {
      ...mockOrder,
      instructions: 'Both knees ||priorityUuid:e724bdb6-2c75-4b6f-a00c-d43f2c372974||',
    });

    expect(getRow()).toHaveTextContent(/Synthetic Patient.*Female, HC 1001/);
    expect(getRow()).toHaveTextContent('Presumptive diagnosis: Suspected fracture');
    expect(getRow()).toHaveTextContent('Instructions: Both knees');
    expect(getRow()).not.toHaveTextContent('priorityUuid');
    expect(getRow()).toHaveTextContent('Synthetic clinician, Emergency service');
    expect(within(getRow()).getByText('Emergency')).toBeInTheDocument();
  });

  it('says for which day an exam is scheduled', () => {
    mockImagingServer(mockOrder);
    renderTable('toPerform', {
      ...mockOrder,
      scheduledDate: '2027-01-15T00:00:00.000-0500',
      urgency: 'ON_SCHEDULED_DATE',
    });

    expect(getRow()).toHaveTextContent(/Scheduled.*15.*2027/);
  });

  it('links to the chart only for those who can open it', () => {
    mockImagingServer(mockOrder);
    const { unmount } = renderTable('toPerform', mockOrder);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    unmount();

    signIn(imagingServicePrivilege, clinicalChartPrivilege, imagingPrivilege);
    renderTable('toPerform', mockOrder);
    expect(screen.getByRole('link', { name: 'Synthetic Patient' })).toHaveAttribute(
      'href',
      expect.stringContaining(`/patient/${mockPatientUuid}/chart/Imaging`),
    );
  });

  it('marks an exam as performed, and the notice undoes it', async () => {
    const server = mockImagingServer(mockOrder);
    renderTable('toPerform', mockOrder);
    markAsPerformed();

    await waitFor(() => expect(showSnackbar).toHaveBeenCalledTimes(1));
    const [notice] = vi.mocked(showSnackbar).mock.lastCall;
    expect(notice).toMatchObject({ actionButtonLabel: 'Undo', kind: 'success', subtitle: examName });

    await act(async () => notice.onActionButtonClick());
    await waitFor(() => expect(showSnackbar).toHaveBeenCalledTimes(2));
    expect(server.writes).toEqual([
      [mockOrderUrl, { fulfillerStatus: 'IN_PROGRESS' }],
      [mockOrderUrl, { fulfillerStatus: 'RECEIVED' }],
    ]);
  });

  it('says that somebody else attended the exam, and does not attend it again', async () => {
    const server = mockImagingServer(performedOrder);
    renderTable('toPerform', mockOrder);
    markAsPerformed();

    await waitFor(() =>
      expect(showSnackbar).toHaveBeenCalledWith(
        expect.objectContaining({ kind: 'error', title: 'Somebody else already changed this exam' }),
      ),
    );
    expect(server.writes).toEqual([]);
  });

  it('says that the change was not saved, without details of the server', async () => {
    const server = mockImagingServer(mockOrder);
    server.unavailable = /fulfillerdetails/;
    renderTable('toPerform', mockOrder);
    markAsPerformed();

    await waitFor(() => expect(showSnackbar).toHaveBeenCalledTimes(1));
    expect(showSnackbar).toHaveBeenCalledWith({
      kind: 'error',
      title: 'The change could not be saved',
      subtitle: 'Try again.',
    });
  });

  it('opens the report form and the rejection of a pending exam', () => {
    mockImagingServer(performedOrder);
    renderTable('toReport', performedOrder);

    fireEvent.click(screen.getByRole('button', { name: `Write report: ${examName}` }));
    expect(launchWorkspace2).toHaveBeenCalledWith(imagingReportWorkspace, { order: performedOrder });

    chooseFromRowMenu(examName, 'Reject exam');
    expect(showModal).toHaveBeenCalledWith(rejectExamModal, expect.objectContaining({ order: performedOrder }));
  });

  it('shows the report of a finished exam and lets it be corrected', () => {
    mockImagingServer(reportedOrder);
    renderTable('finished', reportedOrder);
    expect(within(getRow()).getByText('Reported')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: `View report: ${examName}` }));
    expect(showModal).toHaveBeenCalledWith(imagingReportModal, expect.objectContaining({ order: reportedOrder }));

    chooseFromRowMenu(examName, 'Correct report');
    expect(launchWorkspace2).toHaveBeenCalledWith(imagingReportWorkspace, { order: reportedOrder });
  });

  it('says why an exam was rejected, and returning it clears that reason', async () => {
    const server = mockImagingServer(rejectedOrder);
    renderTable('finished', rejectedOrder);
    expect(getRow()).toHaveTextContent('Reason for rejection: The patient left');
    expect(screen.queryByRole('button', { name: /View report/ })).not.toBeInTheDocument();

    chooseFromRowMenu(examName, 'Return to be performed');
    await waitFor(() =>
      expect(server.writes).toEqual([[mockOrderUrl, { fulfillerStatus: 'RECEIVED', fulfillerComment: '' }]]),
    );
  });

  it.each<[ExamStage, ImagingOrder, Array<string>]>([
    ['toPerform', mockOrder, []],
    ['toReport', performedOrder, []],
    ['finished', reportedOrder, [`View report: ${examName}`]],
  ])('only lets read the exams of the list %s without the privilege to attend them', (stage, order, actions) => {
    signIn(imagingServicePrivilege);
    mockImagingServer(order);
    renderTable(stage, order);

    expect(screen.queryAllByRole('button').map((button) => button.getAttribute('aria-label'))).toEqual(actions);
  });

  it('finds an exam by the medical record number of the patient', () => {
    const orders = Array.from({ length: 11 }, (_, index) => ({
      ...mockOrder,
      uuid: `order-${index}`,
      patient: {
        ...mockOrder.patient,
        identifiers: [{ ...mockOrder.patient.identifiers[0], identifier: `90${index}` }],
        person: { ...mockOrder.patient.person, display: `Patient ${index}` },
      },
    }));
    mockImagingServer(...orders);
    render(<ExamOrdersTable label="Exams" orders={orders} stage="toPerform" />);

    fireEvent.change(screen.getByRole('searchbox'), { target: { value: '907' } });
    expect(screen.getAllByRole('row')).toHaveLength(2);
    expect(getRow()).toHaveTextContent('Patient 7');
  });
});
