import { showSnackbar } from '@openmrs/esm-framework';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { mockImagingServer, mockOrder, mockOrderUrl, signIn } from '../../test-utils/imaging-service';
import { imagingServiceEditPrivilege } from '../imaging/constants';
import RejectExamModal from './reject-exam.modal';

const closeModal = vi.fn();

const getRejectButton = () => screen.getByRole('button', { name: 'Reject exam' });
const writeReason = (value: string) =>
  fireEvent.change(screen.getByRole('textbox', { name: 'Reason for rejection' }), { target: { value } });

describe('RejectExamModal', () => {
  beforeEach(() => signIn(imagingServiceEditPrivilege));

  it('rejects the exam only with a reason', async () => {
    const server = mockImagingServer(mockOrder);
    render(<RejectExamModal closeModal={closeModal} order={mockOrder} />);
    expect(screen.getByText('Knee X-ray, Synthetic Patient')).toBeInTheDocument();
    expect(getRejectButton()).toBeDisabled();
    writeReason('   ');
    expect(getRejectButton()).toBeDisabled();

    writeReason(' The patient left ');
    fireEvent.click(getRejectButton());
    await waitFor(() => expect(closeModal).toHaveBeenCalledTimes(1));
    expect(server.writes).toEqual([
      [mockOrderUrl, { fulfillerStatus: 'DECLINED', fulfillerComment: 'The patient left' }],
    ]);
  });

  it('stays open with the reason when it could not be saved', async () => {
    const server = mockImagingServer(mockOrder);
    server.unavailable = /fulfillerdetails/;
    render(<RejectExamModal closeModal={closeModal} order={mockOrder} />);
    writeReason('The patient left');
    fireEvent.click(getRejectButton());

    await waitFor(() => expect(showSnackbar).toHaveBeenCalledWith(expect.objectContaining({ kind: 'error' })));
    expect(closeModal).not.toHaveBeenCalled();
    expect(screen.getByRole('textbox')).toHaveValue('The patient left');
    await waitFor(() => expect(getRejectButton()).toBeEnabled());
  });
});
