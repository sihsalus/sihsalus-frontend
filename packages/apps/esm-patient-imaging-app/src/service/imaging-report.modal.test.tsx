import { fireEvent, screen, waitFor } from '@testing-library/react';
import { useReactToPrint } from 'react-to-print';
import { renderWithSwr } from 'test-utils';
import { mockImagingServer, mockOrder, mockReport, signIn } from '../../test-utils/imaging-service';
import { imagingServicePrivilege } from '../imaging/constants';
import ImagingReportModal from './imaging-report.modal';

vi.mock('react-to-print', () => ({ useReactToPrint: vi.fn() }));

const print = vi.fn();
const closeModal = vi.fn();
const reportedOrder = { ...mockOrder, fulfillerStatus: 'COMPLETED' };

const renderModal = () => renderWithSwr(<ImagingReportModal closeModal={closeModal} order={reportedOrder} />);
const getPrintButton = () => screen.getByRole('button', { name: 'Print' });
const detail = (term: string) => screen.getByText(term).nextElementSibling;
const getPrintOptions = () => vi.mocked(useReactToPrint).mock.lastCall[0];

describe('ImagingReportModal', () => {
  beforeEach(() => {
    signIn(imagingServicePrivilege);
    vi.mocked(useReactToPrint).mockReturnValue(print);
  });

  it('prints the data that the health record standard asks for', async () => {
    const server = mockImagingServer(reportedOrder);
    server.observations = [mockReport('No fracture lines', 'Normal knee')];
    renderModal();
    await waitFor(() => expect(getPrintButton()).toBeEnabled());

    expect(screen.getByText('Test Hospital')).toBeInTheDocument();
    expect(detail('Patient')).toHaveTextContent('Synthetic Patient');
    expect(detail('Medical record no.')).toHaveTextContent('1001');
    expect(detail('Issued on')).toHaveTextContent('2026');
    expect(detail('Exam')).toHaveTextContent('Knee X-ray');
    expect(detail('Report no.')).toHaveTextContent('ORD-7');
    expect(detail('Service')).toHaveTextContent('Emergency service');
    expect(detail('Requested by')).toHaveTextContent('Synthetic clinician');
    expect(detail('Presumptive diagnosis')).toHaveTextContent('Suspected fracture');
    expect(detail('Findings')).toHaveTextContent('No fracture lines');
    expect(detail('Diagnosis')).toHaveTextContent('Normal knee');
    expect(detail('Reported by')).toHaveTextContent('Synthetic radiologist');
    expect(screen.getByText('Registration no. CMP 12345')).toBeInTheDocument();

    fireEvent.click(getPrintButton());
    expect(print).toHaveBeenCalledOnce();
    const { contentRef, documentTitle } = getPrintOptions();
    expect(documentTitle).toBe('Imaging report ORD-7');
    expect(contentRef.current).toContainElement(screen.getByText('No fracture lines'));
  });

  it('says that the report could not be printed', async () => {
    const server = mockImagingServer(reportedOrder);
    server.observations = [mockReport('No fracture lines', 'Normal knee')];
    renderModal();
    await waitFor(() => expect(getPrintButton()).toBeEnabled());
    print.mockImplementationOnce(() => getPrintOptions().onPrintError?.('print', new Error('private detail')));
    fireEvent.click(getPrintButton());

    expect(await screen.findByText('The report could not be printed. Try again.')).toBeInTheDocument();
    expect(screen.queryByText(/private detail/)).not.toBeInTheDocument();
  });

  it('has nothing to print when the exam has no report', async () => {
    mockImagingServer(reportedOrder);
    renderModal();

    expect(await screen.findByText('This exam has no report.')).toBeInTheDocument();
    expect(getPrintButton()).toBeDisabled();
  });

  it('can read the report again when it was not available', async () => {
    const server = mockImagingServer(reportedOrder);
    server.unavailable = /encounter/;
    renderModal();
    expect(await screen.findByText('The report could not be loaded.')).toBeInTheDocument();
    expect(getPrintButton()).toBeDisabled();

    server.unavailable = null;
    server.observations = [mockReport('No fracture lines', 'Normal knee')];
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('No fracture lines')).toBeInTheDocument();
  });
});
