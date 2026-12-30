import { showModal } from '@openmrs/esm-framework';
import { fireEvent, render, screen, within } from '@testing-library/react';
import {
  chooseFromRowMenu,
  mockOrigin,
  mockPatientUuid,
  mockSeries,
  mockServer,
  mockStudy,
} from '../../../test-utils/imaging';
import * as api from '../../api';
import type { Series } from '../../types';
import { seriesDeleteConfirmationDialog } from '../constants';
import { useImagingAccess } from '../utils/use-imaging-access';
import SeriesDetailsTable from './series-details-table.component';

vi.mock('../../api');
vi.mock('./instances-details-table.component', () => ({
  default: ({ seriesInstanceUID }: { seriesInstanceUID: string }) => (
    <div data-testid="images">{`Images of ${seriesInstanceUID}`}</div>
  ),
}));
vi.mock('../utils/use-imaging-access', () => ({ useImagingAccess: vi.fn() }));

type SeriesResponse = ReturnType<typeof api.useStudySeries>;

const mockResponse = (response: Partial<SeriesResponse>) =>
  vi
    .mocked(api.useStudySeries)
    .mockReturnValue({ data: undefined, error: undefined, isLoading: false, ...response } as SeriesResponse);

const renderSeries = (series: Array<Series>, canDelete?: boolean) => {
  mockResponse({ data: series });
  return render(
    <SeriesDetailsTable
      canDelete={canDelete}
      orthancConfig={mockServer}
      patientUuid={mockPatientUuid}
      studyId={mockStudy.id}
      studyInstanceUID={mockStudy.studyInstanceUID}
    />,
  );
};

describe('SeriesDetailsTable', () => {
  beforeEach(() => {
    vi.mocked(useImagingAccess).mockReturnValue({ canWrite: true, isOnline: true });
    vi.stubGlobal('location', { origin: mockOrigin });
  });

  afterEach(() => vi.unstubAllGlobals());

  it('lists the series by number, with the type of exam in words', () => {
    renderSeries([
      { ...mockSeries, seriesInstanceUID: '1.10', seriesNumber: '10', seriesDescription: 'Tenth series' },
      {
        ...mockSeries,
        seriesInstanceUID: '1.2',
        seriesNumber: '2',
        seriesDescription: 'Second series',
        modality: 'CT',
      },
    ]);
    const rows = screen.getAllByRole('row').slice(1);
    expect(within(rows[0]).getByText('Second series')).toBeInTheDocument();
    expect(within(rows[0]).getByText('Computed tomography')).toBeInTheDocument();
    expect(within(rows[1]).getByText('Tenth series')).toBeInTheDocument();
    expect(within(rows[1]).getByText('Digital radiography')).toBeInTheDocument();
    expect(api.useStudySeries).toHaveBeenCalledWith(mockStudy.id);
  });

  it('opens only the chosen series in the viewer', () => {
    renderSeries([mockSeries]);
    expect(screen.getByRole('link', { name: 'View images: Frontal view' })).toHaveAttribute(
      'href',
      `${mockOrigin}/imaging/viewer?StudyInstanceUIDs=1.2.3&SeriesInstanceUIDs=1.2.3.4`,
    );
  });

  it('names a series without description by its type of exam', () => {
    renderSeries([{ ...mockSeries, seriesDescription: '' }]);
    expect(screen.getByRole('link', { name: 'View images: Digital radiography' })).toBeInTheDocument();
  });

  it('offers deletion only where the caller allows it', () => {
    const { unmount } = renderSeries([mockSeries]);
    expect(screen.queryByRole('button', { name: /More options/ })).not.toBeInTheDocument();
    unmount();

    renderSeries([mockSeries], true);
    chooseFromRowMenu('Frontal view', 'Remove series');
    expect(showModal).toHaveBeenCalledWith(
      seriesDeleteConfirmationDialog,
      expect.objectContaining({
        orthancSeriesUID: mockSeries.orthancSeriesUID,
        patientUuid: mockPatientUuid,
        studyId: mockStudy.id,
      }),
    );
  });

  it('does not offer deletion to a read-only user', () => {
    vi.mocked(useImagingAccess).mockReturnValue({ canWrite: false, isOnline: true });
    renderSeries([mockSeries], true);
    expect(screen.queryByRole('button', { name: /More options/ })).not.toBeInTheDocument();
  });

  it('shows the images of a series in its details', () => {
    renderSeries([mockSeries]);
    fireEvent.click(screen.getByRole('button', { name: 'Details of Frontal view' }));
    expect(screen.getByTestId('images')).toHaveTextContent('Images of 1.2.3.4');
  });

  it('distinguishes loading, an empty study and a read error', () => {
    mockResponse({ isLoading: true });
    const table = (
      <SeriesDetailsTable
        orthancConfig={mockServer}
        patientUuid={mockPatientUuid}
        studyId={mockStudy.id}
        studyInstanceUID={mockStudy.studyInstanceUID}
      />
    );
    const { rerender } = render(table);
    expect(screen.getByText('Loading series...')).toBeInTheDocument();

    mockResponse({ data: [] });
    rerender(<div>{table}</div>);
    expect(screen.getByText('This study has no series.')).toBeInTheDocument();

    mockResponse({ data: [], error: new Error('backend-failed') });
    rerender(<section>{table}</section>);
    expect(screen.getByRole('heading', { name: 'Series' })).toBeInTheDocument();
    expect(screen.queryByText('This study has no series.')).not.toBeInTheDocument();
    expect(screen.queryByText(/backend-failed/)).not.toBeInTheDocument();
  });
});
