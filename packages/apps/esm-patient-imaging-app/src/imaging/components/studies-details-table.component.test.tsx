import { showModal } from '@openmrs/esm-framework';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { chooseFromRowMenu, mockOrigin, mockPatientUuid, mockStudy, openRowMenu } from '../../../test-utils/imaging';
import type { DicomStudy } from '../../types';
import { studyComparisonDialog, studyDeleteConfirmationDialog, studyUnlinkConfirmationDialog } from '../constants';
import { useImagingAccess } from '../utils/use-imaging-access';
import StudiesDetailTable from './studies-details-table.component';

vi.mock('./series-details-table.component', () => ({
  default: ({ studyId, canDelete }: { studyId: number; canDelete?: boolean }) => (
    <div data-testid="series">{`Series of study ${studyId}${canDelete ? ' with deletion' : ''}`}</div>
  ),
}));
vi.mock('../utils/use-imaging-access', () => ({ useImagingAccess: vi.fn() }));

const studyName = 'Chest X-ray, 29-Aug-2025';

const renderStudies = (studies: Array<DicomStudy>) =>
  render(<StudiesDetailTable patientUuid={mockPatientUuid} studies={studies} />);

const withDifference = (tag: string): DicomStudy => ({
  ...mockStudy,
  linkStatus: 1,
  comparisonResult: JSON.stringify({ score: 80, differences: [{ tag, fromOpenmrs: 'One', fromPacs: 'Other' }] }),
});

describe('StudiesDetailTable', () => {
  beforeEach(() => {
    vi.mocked(useImagingAccess).mockReturnValue({ canWrite: true, isOnline: true });
    vi.stubGlobal('location', { origin: mockOrigin });
  });

  afterEach(() => vi.unstubAllGlobals());

  it('lists the newest study first, with readable dates and names', () => {
    renderStudies([
      { ...mockStudy, id: 1, studyDescription: 'Older study', studyDate: '20240115' },
      { ...mockStudy, id: 2, studyDescription: 'Undated study', studyDate: '' },
      { ...mockStudy, id: 3, studyDescription: 'Newer study' },
    ]);
    const rows = screen.getAllByRole('row').slice(1);
    expect(within(rows[0]).getByText('Newer study')).toBeInTheDocument();
    expect(within(rows[0]).getByText('29-Aug-2025')).toBeInTheDocument();
    expect(within(rows[0]).getByText('SYNTHETIC PATIENT')).toBeInTheDocument();
    expect(within(rows[1]).getByText('Older study')).toBeInTheDocument();
    expect(within(rows[2]).getByText('Undated study')).toBeInTheDocument();
  });

  it('opens the images in the SIHSALUS viewer with a link', () => {
    renderStudies([mockStudy]);
    const link = screen.getByRole('link', { name: `View images: ${studyName}` });
    expect(link).toHaveAttribute('href', `${mockOrigin}/imaging/viewer?StudyInstanceUIDs=1.2.3`);
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('opens Orthanc when the SIHSALUS viewer does not read that server', () => {
    const orthancConfiguration = { ...mockStudy.orthancConfiguration, orthancProxyUrl: 'https://other.example/pacs' };
    renderStudies([{ ...mockStudy, orthancConfiguration }]);
    expect(screen.getByRole('link', { name: `Open in Orthanc: ${studyName}` })).toHaveAttribute(
      'href',
      'https://other.example/pacs/ui/app/#/filtered-studies?StudyInstanceUID=1.2.3&expand=series',
    );
    expect(screen.queryByRole('link', { name: /View images/ })).not.toBeInTheDocument();
  });

  it('says when the images cannot be opened from the browser', () => {
    const orthancConfiguration = { ...mockStudy.orthancConfiguration, orthancProxyUrl: undefined };
    renderStudies([{ ...mockStudy, orthancConfiguration }]);
    expect(screen.getByText('No viewer for this server')).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it.each([
    ['Delete study', studyDeleteConfirmationDialog],
    ['Unlink from this patient', studyUnlinkConfirmationDialog],
  ])('asks for confirmation: %s', (itemText, dialog) => {
    renderStudies([mockStudy]);
    chooseFromRowMenu(studyName, itemText);
    expect(showModal).toHaveBeenCalledWith(
      dialog,
      expect.objectContaining({ patientUuid: mockPatientUuid, studyId: mockStudy.id }),
    );
  });

  it('warns when the patient of the study differs from the request, and offers to compare them', () => {
    const study = withDifference('PatientName');
    renderStudies([study]);
    expect(screen.getByText('Check the patient')).toBeInTheDocument();
    chooseFromRowMenu(studyName, 'Compare with the request');
    expect(showModal).toHaveBeenCalledWith(
      studyComparisonDialog,
      expect.objectContaining({ comparisonResult: study.comparisonResult, studyId: study.id }),
    );
  });

  it('offers the comparison without a warning when only technical data differ', () => {
    renderStudies([withDifference('StationName')]);
    expect(screen.queryByText('Check the patient')).not.toBeInTheDocument();
    openRowMenu(studyName);
    expect(screen.getByText('Compare with the request')).toBeInTheDocument();
  });

  it('does not offer the comparison for a study linked by a person', () => {
    renderStudies([{ ...withDifference('PatientName'), linkStatus: 0 }]);
    expect(screen.queryByText('Check the patient')).not.toBeInTheDocument();
    openRowMenu(studyName);
    expect(screen.queryByText('Compare with the request')).not.toBeInTheDocument();
  });

  it('lets a read-only user open the images but not change the studies', () => {
    vi.mocked(useImagingAccess).mockReturnValue({ canWrite: false, isOnline: true });
    renderStudies([withDifference('PatientName')]);
    expect(screen.getByRole('link', { name: `View images: ${studyName}` })).toBeInTheDocument();
    openRowMenu(studyName);
    expect(screen.getByText('Open in Orthanc')).toBeInTheDocument();
    expect(screen.queryByText('Compare with the request')).not.toBeInTheDocument();
    expect(screen.queryByText('Unlink from this patient')).not.toBeInTheDocument();
    expect(screen.queryByText('Delete study')).not.toBeInTheDocument();
  });

  it('shows the series and the identifiers in the details', () => {
    renderStudies([mockStudy]);
    expect(screen.queryByText('1.2.3')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: `Details of ${studyName}` }));
    expect(screen.getByTestId('series')).toHaveTextContent('Series of study 1 with deletion');
    expect(screen.getByText('1.2.3')).toBeInTheDocument();
    expect(screen.getByText('http://orthanc:8042')).toBeInTheDocument();
  });

  it('searches by study, patient or date only when the studies need more than one page', () => {
    const studies = Array.from({ length: 11 }, (_, index) => ({
      ...mockStudy,
      id: index + 1,
      studyDescription: index === 0 ? 'Ecografía renal' : `Study ${index + 1}`,
      studyDate: index === 1 ? '20240115' : mockStudy.studyDate,
    }));
    const { rerender } = renderStudies(studies);
    const search = screen.getByRole('searchbox', { name: 'Search by name, study or date' });

    fireEvent.change(search, { target: { value: 'ecografia SYNTHETIC' } });
    expect(screen.getAllByRole('row')).toHaveLength(2);
    expect(screen.getByText('Ecografía renal')).toBeInTheDocument();

    fireEvent.change(search, { target: { value: '15-Jan-2024' } });
    expect(screen.getAllByRole('row')).toHaveLength(2);
    expect(screen.getByText('Study 2')).toBeInTheDocument();

    fireEvent.change(search, { target: { value: 'missing' } });
    expect(screen.getByText('No study matches the search.')).toBeInTheDocument();

    rerender(<StudiesDetailTable patientUuid={mockPatientUuid} studies={studies.slice(0, 10)} />);
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
    expect(screen.getAllByRole('row')).toHaveLength(11);
  });
});
