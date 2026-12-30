import { render, screen, waitFor } from '@testing-library/react';
import type { Mock } from 'vitest';
import InstancePreviewModal from './instance-preview.modal';
import '@testing-library/jest-dom';
import { showSnackbar } from '@openmrs/esm-framework';
import { act } from '@testing-library/react';
import * as api from '../../api';

vi.mock('../../api');
vi.mock('@openmrs/esm-framework', async () => ({
  ...(await vi.importActual('@openmrs/esm-framework')),
  showSnackbar: vi.fn(),
}));

describe('InstancePreviewModal', () => {
  const closeMock = vi.fn();
  const defaultProps = {
    closeInstancePreviewModal: closeMock,
    studyId: 1,
    orthancInstanceUID: 'UID123',
    imageName: 'Image 3',
  };

  const setup = () => render(<InstancePreviewModal {...defaultProps} />);

  beforeEach(() => {
    vi.clearAllMocks();
  });

  beforeAll(() => {
    global.URL.createObjectURL = vi.fn(() => 'blob:mock-url');
  });

  afterAll(() => {
    (global.URL.createObjectURL as Mock).mockRestore?.();
  });

  it('renders loading state initially', async () => {
    (api.previewInstance as Mock).mockReturnValue(new Promise(() => {}));

    await act(async () => {
      setup();
    });

    expect(screen.getByText(/Loading image/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Image 3' })).toBeInTheDocument();
  });

  it('renders image after successful fetch', async () => {
    const blob = new Blob(['fake image'], { type: 'image/png' });

    const response = { blob: vi.fn().mockResolvedValue(blob) };
    (api.previewInstance as Mock).mockResolvedValue(response);

    setup();

    await waitFor(() => {
      const img = screen.getByRole('img', { name: 'Image 3' }) as HTMLImageElement;
      expect(img).toBeInTheDocument();
      expect((img as HTMLImageElement).src).toContain('blob:mock-url');
    });
  });

  it('handles fetch error', async () => {
    const error = new Error('Failed to fetch');
    (api.previewInstance as Mock).mockImplementation(() => Promise.reject(error));

    setup();

    await waitFor(() => {
      expect(showSnackbar).toHaveBeenCalledWith(
        expect.objectContaining({
          kind: 'error',
          title: 'The image could not be shown',
          subtitle: 'The operation could not be completed. Refresh and check the result before trying again.',
        }),
      );
      expect(closeMock).toHaveBeenCalled();
    });
  });

  it('renders and finishes loading', async () => {
    const blob = new Blob(['fake image'], { type: 'image/png' });
    const response = { blob: vi.fn().mockResolvedValue(blob) };
    (api.previewInstance as Mock).mockResolvedValue(response);

    setup();

    // wait for the imageData update
    await waitFor(() => {
      const img = screen.getByRole('img', { name: 'Image 3' }) as HTMLImageElement;
      expect(img).toBeInTheDocument();
      expect(img.src).toContain('blob:mock-url');
    });
  });
});

vi.mock('../utils/use-imaging-access', () => ({ useImagingAccess: vi.fn(() => ({ canWrite: true, isOnline: true })) }));
