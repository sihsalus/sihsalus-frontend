import { type UploadedFile, useConfig } from '@openmrs/esm-framework';
import { useAllowedFileExtensions } from '@openmrs/esm-patient-common-lib';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import CameraMediaUploaderModal from './camera-media-uploader.component';

vi.mock('@openmrs/esm-patient-common-lib', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@openmrs/esm-patient-common-lib')>()),
  useAllowedFileExtensions: vi.fn(),
}));

const mockUseAllowedFileExtensions = vi.mocked(useAllowedFileExtensions);

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(useConfig).mockReturnValue({ maxFileSize: 5 });
  vi.stubGlobal(
    'createImageBitmap',
    vi.fn(async () => ({ close: vi.fn(), height: 480, width: 640 })),
  );
  mockUseAllowedFileExtensions.mockReturnValue({
    allowedFileExtensions: [],
    error: undefined,
    isConfigured: false,
    isLoading: false,
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function permitOnServer(...allowedFileExtensions: Array<string>) {
  mockUseAllowedFileExtensions.mockReturnValue({
    allowedFileExtensions,
    error: undefined,
    isConfigured: true,
    isLoading: false,
  });
}

it('keeps the configured lookup and intersects an explicit allowlist by default', () => {
  mockUseAllowedFileExtensions.mockReturnValue({
    allowedFileExtensions: ['jpg'],
    error: undefined,
    isConfigured: true,
    isLoading: false,
  });

  const { getByText } = render(
    <CameraMediaUploaderModal allowedExtensions={['pdf']} closeModal={vi.fn()} saveFile={vi.fn()} />,
  );

  expect(mockUseAllowedFileExtensions).toHaveBeenCalledWith(true);
  expect(getByText('Attachment upload unavailable')).toBeInTheDocument();
});

it('skips the configured lookup only for an explicit workflow opt-in', () => {
  render(
    <CameraMediaUploaderModal
      allowedExtensions={['pdf']}
      closeModal={vi.fn()}
      saveFile={vi.fn()}
      skipConfiguredAllowlistLookup
    />,
  );

  expect(mockUseAllowedFileExtensions).toHaveBeenCalledWith(false);
});

it('keeps the server-configured allowlist lookup for the generic uploader', () => {
  render(<CameraMediaUploaderModal closeModal={vi.fn()} saveFile={vi.fn()} />);

  expect(mockUseAllowedFileExtensions).toHaveBeenCalledWith(true);
});

it('offers the camera when the server permits JPG but not PNG', () => {
  permitOnServer('pdf', 'jpg');

  render(<CameraMediaUploaderModal closeModal={vi.fn()} saveFile={vi.fn()} />);

  expect(screen.getByRole('tab', { name: 'Camera' })).toBeInTheDocument();
  expect(screen.getByText('Permitted files: pdf, jpg, up to 5 MB each.')).toBeInTheDocument();
});

it('does not offer the camera when only documents are permitted', () => {
  permitOnServer('pdf', 'jpg');

  render(<CameraMediaUploaderModal allowedExtensions={['pdf']} closeModal={vi.fn()} saveFile={vi.fn()} />);

  expect(screen.queryByRole('tab')).not.toBeInTheDocument();
  expect(screen.queryByText(/Large photos are reduced/)).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Choose files or drag them here' })).toBeInTheDocument();
});

it('gives all the reviewed files to a caller that sends them later', async () => {
  permitOnServer('png');
  const user = userEvent.setup();
  const closeModal = vi.fn();
  const onFilesReady = vi.fn<(files: Array<UploadedFile>) => void>();
  const { container } = render(
    <CameraMediaUploaderModal closeModal={closeModal} multipleFiles onFilesReady={onFilesReady} />,
  );

  fireEvent.change(container.querySelector('input[type="file"]'), {
    target: { files: ['first.png', 'second.png'].map((name) => new File(['image'], name, { type: 'image/png' })) },
  });
  await waitFor(() => expect(screen.getByRole('textbox', { name: 'Image name' })).toHaveValue('first'));
  await user.click(screen.getByRole('button', { name: 'Use photo' }));
  await waitFor(() => expect(screen.getByRole('textbox', { name: 'Image name' })).toHaveValue('second'));
  expect(onFilesReady).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: 'Use photo' }));

  await waitFor(() => expect(onFilesReady).toHaveBeenCalledOnce());
  expect(onFilesReady.mock.calls[0][0].map(({ fileName }) => fileName)).toEqual(['first.png', 'second.png']);
  expect(closeModal).toHaveBeenCalledOnce();
});
