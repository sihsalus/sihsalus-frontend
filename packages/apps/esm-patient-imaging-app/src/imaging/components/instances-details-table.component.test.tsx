import { showModal } from '@openmrs/esm-framework';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { mockInstance, mockSeries, mockStudy } from '../../../test-utils/imaging';
import * as api from '../../api';
import type { Instance } from '../../types';
import { instancePreviewDialog } from '../constants';
import { useImagingAccess } from '../utils/use-imaging-access';
import InstancesDetailsTable from './instances-details-table.component';

vi.mock('../../api');
vi.mock('../utils/use-imaging-access', () => ({ useImagingAccess: vi.fn() }));

type InstancesResponse = ReturnType<typeof api.useStudyInstances>;

const mockResponse = (response: Partial<InstancesResponse>) =>
  vi
    .mocked(api.useStudyInstances)
    .mockReturnValue({ data: undefined, error: undefined, isLoading: false, ...response } as InstancesResponse);

const renderInstances = (instances: Array<Instance>, seriesModality = mockSeries.modality) => {
  mockResponse({ data: instances });
  return render(
    <InstancesDetailsTable
      seriesInstanceUID={mockSeries.seriesInstanceUID}
      seriesModality={seriesModality}
      studyId={mockStudy.id}
    />,
  );
};

describe('InstancesDetailsTable', () => {
  beforeEach(() => {
    vi.mocked(useImagingAccess).mockReturnValue({ canWrite: true, isOnline: true });
  });

  it('lists the images by number', () => {
    renderInstances([
      { ...mockInstance, sopInstanceUID: '1.10', instanceNumber: '10' },
      { ...mockInstance, sopInstanceUID: '1.2', instanceNumber: '2' },
    ]);
    const rows = screen.getAllByRole('row').slice(1);
    expect(within(rows[0]).getByText('Image 2')).toBeInTheDocument();
    expect(within(rows[1]).getByText('Image 10')).toBeInTheDocument();
    expect(api.useStudyInstances).toHaveBeenCalledWith(mockStudy.id, mockSeries.seriesInstanceUID);
  });

  it('shows the frames only of the images that have several', () => {
    renderInstances([mockInstance, { ...mockInstance, sopInstanceUID: '1.9', numberOfFrames: '24' }]);
    expect(screen.getAllByText(/^Frames/)).toHaveLength(1);
    expect(screen.getByText('Frames: 24')).toBeInTheDocument();
  });

  it('previews the chosen image in a dialog', () => {
    renderInstances([
      mockInstance,
      { ...mockInstance, sopInstanceUID: '1.9', instanceNumber: '2', orthancInstanceUID: 'second-image' },
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Preview: Image 2' }));
    expect(showModal).toHaveBeenCalledWith(
      instancePreviewDialog,
      expect.objectContaining({ imageName: 'Image 2', orthancInstanceUID: 'second-image', studyId: mockStudy.id }),
    );
  });

  it.each(['RTSTRUCT', 'RTDOSE'])('does not offer a preview of %s objects, which are not pictures', (modality) => {
    renderInstances([mockInstance], modality);
    expect(screen.getByText('Preview unavailable')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Preview/ })).not.toBeInTheDocument();
  });

  it('disables the preview without connection', () => {
    vi.mocked(useImagingAccess).mockReturnValue({ canWrite: false, isOnline: false });
    renderInstances([mockInstance]);
    expect(screen.getByRole('button', { name: 'Preview: Image 1' })).toBeDisabled();
  });

  it('distinguishes loading, an empty series and a read error', () => {
    const table = (
      <InstancesDetailsTable
        seriesInstanceUID={mockSeries.seriesInstanceUID}
        seriesModality={mockSeries.modality}
        studyId={mockStudy.id}
      />
    );
    mockResponse({ isLoading: true });
    const { rerender } = render(table);
    expect(screen.getByText('Loading images...')).toBeInTheDocument();

    mockResponse({ data: [] });
    rerender(<div>{table}</div>);
    expect(screen.getByText('This series has no images.')).toBeInTheDocument();

    mockResponse({ data: [], error: new Error('backend-failed') });
    rerender(<section>{table}</section>);
    expect(screen.getByRole('heading', { name: 'Images' })).toBeInTheDocument();
    expect(screen.queryByText('This series has no images.')).not.toBeInTheDocument();
    expect(screen.queryByText(/backend-failed/)).not.toBeInTheDocument();
  });
});
