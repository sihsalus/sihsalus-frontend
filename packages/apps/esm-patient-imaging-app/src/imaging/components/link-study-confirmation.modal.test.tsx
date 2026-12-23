import { showSnackbar } from '@openmrs/esm-framework';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { Mock } from 'vitest';
import { updateStudyLinkStatus, useStudiesByPatient } from '../../api';
import LinkingStudyModal from './link-study-confirmation.modal';

vi.mock('../../api', () => ({
  updateStudyLinkStatus: vi.fn(),
  useStudiesByPatient: vi.fn(),
}));

describe('LinkingStudyModal', () => {
  const closeModalMock = vi.fn();
  const mutateMock = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    (useStudiesByPatient as Mock).mockReturnValue({ mutate: mutateMock });
  });

  const defaultProps = {
    closeLinkingStudyModal: closeModalMock,
    comparisonResult: JSON.stringify({
      score: 85,
      differences: [
        { tag: 'PatientName', fromOpenmrs: 'DOE^JOHN', fromPacs: 'DOE^J' },
        { tag: 'PatientBirthDate', fromOpenmrs: '19900101', fromPacs: null },
      ],
    }),
    studyId: 123,
    patientUuid: 'patient-uuid-123',
  };

  it('shows side by side what differs between the request and the study', () => {
    render(<LinkingStudyModal {...defaultProps} />);

    const [, name, birthDate] = screen.getAllByRole('row');
    expect(
      within(name)
        .getAllByRole('cell')
        .map(({ textContent }) => textContent),
    ).toEqual(['Patient', 'DOE JOHN', 'DOE J']);
    expect(
      within(birthDate)
        .getAllByRole('cell')
        .map(({ textContent }) => textContent),
    ).toEqual(['Date of birth', '01-Jan-1990', '—']);
  });

  it('shows empty state when no differences', () => {
    const props = { ...defaultProps, comparisonResult: JSON.stringify({ score: 0, differences: [] }) };
    render(<LinkingStudyModal {...props} />);
    expect(screen.getByText('No comparison data available')).toBeInTheDocument();
  });

  it('calls closeModal when close button clicked', () => {
    render(<LinkingStudyModal {...defaultProps} />);
    fireEvent.click(screen.getByTestId('footer-close-button'));
    expect(closeModalMock).toHaveBeenCalled();
  });

  it('records that a person accepted the study', async () => {
    (updateStudyLinkStatus as Mock).mockResolvedValueOnce({});
    render(<LinkingStudyModal {...defaultProps} />);

    fireEvent.click(screen.getByRole('button', { name: 'It is correct' }));

    await waitFor(() => {
      expect(updateStudyLinkStatus).toHaveBeenCalledWith(0, 123, expect.any(AbortController));
      expect(mutateMock).toHaveBeenCalled();
      expect(closeModalMock).toHaveBeenCalled();
      expect(showSnackbar).toHaveBeenCalledWith(expect.objectContaining({ kind: 'success' }));
    });
  });

  it('shows error snackbar on API failure', async () => {
    (updateStudyLinkStatus as Mock).mockRejectedValueOnce(new Error('API Error'));
    render(<LinkingStudyModal {...defaultProps} />);

    fireEvent.click(screen.getByRole('button', { name: 'It is correct' }));

    await waitFor(() => {
      expect(showSnackbar).toHaveBeenCalledWith(
        expect.objectContaining({
          kind: 'error',
          subtitle: 'The operation could not be completed. Refresh and check the result before trying again.',
        }),
      );
    });
  });
  it.each([
    '{}',
    'null',
    '{"score":10,"differences":null}',
    '{"score":10,"differences":{}}',
    '{"score":101,"differences":[]}',
    'invalid',
  ])('keeps invalid comparison data from confirming a link: %s', (comparisonResult) => {
    render(<LinkingStudyModal {...defaultProps} comparisonResult={comparisonResult} />);
    expect(screen.getByText('No comparison data available')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'It is correct' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'It is correct' }));
    expect(updateStudyLinkStatus).not.toHaveBeenCalled();
  });
});

vi.mock('../utils/use-imaging-access', () => ({ useImagingAccess: vi.fn(() => ({ canWrite: true, isOnline: true })) }));
