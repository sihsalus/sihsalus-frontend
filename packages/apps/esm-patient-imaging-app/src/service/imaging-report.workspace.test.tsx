import { showModal, showSnackbar, useConnectivity } from '@openmrs/esm-framework';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { renderWithSwr } from 'test-utils';
import { mockConfig, mockImagingServer, mockOrder, mockReport, signIn } from '../../test-utils/imaging-service';
import {
  clinicalChartPrivilege,
  imagingPrivilege,
  imagingReportModal,
  imagingServiceEditPrivilege,
} from '../imaging/constants';
import ImagingReportWorkspace from './imaging-report.workspace';

type WorkspaceProps = ComponentProps<typeof ImagingReportWorkspace>;

const performedOrder = { ...mockOrder, fulfillerStatus: 'IN_PROGRESS' };
const closeWorkspace = vi.fn();

const renderWorkspace = (order = performedOrder) =>
  renderWithSwr(
    <ImagingReportWorkspace {...({ closeWorkspace, workspaceProps: { order } } as unknown as WorkspaceProps)} />,
  );

const findFindings = () => screen.findByRole('textbox', { name: 'Findings' });
const getDiagnosis = () => screen.getByRole('textbox', { name: 'Diagnosis' });
const write = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } });
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Save report' }));

async function writeReport() {
  write(await findFindings(), ' No fracture lines ');
  write(getDiagnosis(), 'Normal knee');
  save();
}

describe('ImagingReportWorkspace', () => {
  beforeEach(() => {
    signIn(imagingServiceEditPrivilege);
    vi.mocked(useConnectivity).mockReturnValue(true);
    closeWorkspace.mockResolvedValue(true);
  });

  it('saves the report, closes the form and offers to print it', async () => {
    const server = mockImagingServer(performedOrder);
    renderWorkspace();
    await findFindings();
    expect(screen.getByRole('heading', { name: 'Write report' })).toBeInTheDocument();
    expect(screen.getByText('Suspected fracture')).toBeInTheDocument();
    await writeReport();

    await waitFor(() =>
      expect(closeWorkspace).toHaveBeenCalledWith({ closeWindow: true, discardUnsavedChanges: true }),
    );
    expect(server.writes[0][1].groupMembers).toEqual([
      expect.objectContaining({ concept: mockConfig.findingsConceptUuid, value: 'No fracture lines' }),
      expect.objectContaining({ concept: mockConfig.diagnosisConceptUuid, value: 'Normal knee' }),
    ]);
    const [notice] = vi.mocked(showSnackbar).mock.lastCall;
    expect(notice).toMatchObject({ actionButtonLabel: 'Print', kind: 'success', title: 'Report saved' });
    act(() => notice.onActionButtonClick());
    expect(showModal).toHaveBeenCalledWith(imagingReportModal, expect.objectContaining({ order: performedOrder }));
  });

  it('asks for the findings and the diagnosis', async () => {
    const server = mockImagingServer(performedOrder);
    renderWorkspace();
    write(await findFindings(), '   ');
    save();

    expect(await screen.findByText('Write the findings')).toBeInTheDocument();
    expect(screen.getByText('Write the diagnosis')).toBeInTheDocument();
    expect(server.writes).toEqual([]);
  });

  it('opens a saved report to correct it', async () => {
    const server = mockImagingServer({ ...mockOrder, fulfillerStatus: 'COMPLETED' });
    server.observations = [mockReport('No fracture lines', 'Fracture')];
    renderWorkspace({ ...mockOrder, fulfillerStatus: 'COMPLETED' });
    expect(await findFindings()).toHaveValue('No fracture lines');
    expect(screen.getByRole('heading', { name: 'Correct report' })).toBeInTheDocument();

    write(getDiagnosis(), 'Normal knee');
    save();
    await waitFor(() => expect(server.writes).toEqual([['/ws/rest/v1/obs/saved-Fracture', { value: 'Normal knee' }]]));
  });

  it.each([
    [/\/obs$/, /The report could not be saved. Your text is still here/],
    [/fulfillerdetails/, /The report was saved, but the exam is still in "To report"/],
  ])('keeps the text and says what is missing when %s fails', async (unavailable, notice) => {
    const server = mockImagingServer(performedOrder);
    server.unavailable = unavailable;
    renderWorkspace();
    await writeReport();

    expect((await screen.findByText(notice)).closest('[role="alert"]')).toBeInTheDocument();
    expect(getDiagnosis()).toHaveValue('Normal knee');
    expect(closeWorkspace).not.toHaveBeenCalled();
    expect(screen.queryByText(/private server detail/)).not.toBeInTheDocument();
  });

  it('does not write over the report of somebody else', async () => {
    const server = mockImagingServer(performedOrder);
    renderWorkspace();
    await findFindings();
    server.observations = [mockReport('Fracture', 'Fracture')];
    await writeReport();

    expect(await screen.findByText(/Somebody else changed this exam or its report/)).toBeInTheDocument();
    expect(server.writes).toEqual([]);
  });

  it('lets write without a connection, but not save', async () => {
    mockImagingServer(performedOrder);
    vi.mocked(useConnectivity).mockReturnValue(false);
    renderWorkspace();
    write(await findFindings(), 'No fracture lines');

    expect(screen.getByText(/There is no connection. You can keep writing/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save report' })).toBeDisabled();
  });

  it('opens the images of the patient in another tab, for those who can see the chart', async () => {
    mockImagingServer(performedOrder);
    const { unmount } = renderWorkspace();
    await findFindings();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    unmount();

    signIn(imagingServiceEditPrivilege, clinicalChartPrivilege, imagingPrivilege);
    renderWorkspace();
    await findFindings();
    expect(screen.getByRole('link', { name: "View the patient's images" })).toHaveAttribute('target', '_blank');
  });

  it('can read the report again when it was not available', async () => {
    const server = mockImagingServer(performedOrder);
    server.unavailable = /encounter/;
    renderWorkspace();
    expect(await screen.findByText('The report could not be loaded.')).toBeInTheDocument();

    server.unavailable = null;
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await findFindings()).toBeInTheDocument();
  });
});
