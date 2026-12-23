import { showModal, type UploadedFile } from '@openmrs/esm-framework';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import CapturePhoto from './capture-photo.component';

const mockShowModal = vi.mocked(showModal);
const newPhoto = 'data:image/jpeg;base64,bmV3';
const savedPhoto = '/openmrs/ws/rest/v1/obs/photo-uuid/value';

/** What the photo window does when the person confirms the photo. */
function confirmPhoto(base64Content = newPhoto) {
  const props = mockShowModal.mock.lastCall?.[1] as { onFilesReady: (files: Array<UploadedFile>) => void };
  act(() =>
    props.onFilesReady([
      { base64Content, fileDescription: '', fileName: 'photo.jpg', fileType: 'image' } as UploadedFile,
    ]),
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

it.each([
  ['Take photo', 'camera', 'Take photo'],
  ['Upload image', 'upload', 'Add image'],
])('opens the window from "%s" and only permits photos', async (button, initialView, title) => {
  const user = userEvent.setup();
  render(<CapturePhoto onCapturePhoto={vi.fn()} />);

  await user.click(screen.getByRole('button', { name: button }));

  expect(mockShowModal).toHaveBeenCalledWith(
    'capture-photo-modal',
    expect.objectContaining({ allowedExtensions: ['jpg', 'jpeg', 'png'], collectName: false, initialView, title }),
  );
});

it('shows the new photo and gives it to the registration form', async () => {
  const user = userEvent.setup();
  const onCapturePhoto = vi.fn();
  render(<CapturePhoto onCapturePhoto={onCapturePhoto} />);
  expect(screen.getByText('No image to display')).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Take photo' }));
  confirmPhoto();

  expect(screen.getByRole('img', { name: 'Image preview' })).toHaveAttribute('src', newPhoto);
  expect(onCapturePhoto).toHaveBeenCalledWith(newPhoto, expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/));
});

it('replaces the saved photo and returns to it when the new one is cleared', async () => {
  const user = userEvent.setup();
  const onClearPhoto = vi.fn();
  render(<CapturePhoto initialState={savedPhoto} onCapturePhoto={vi.fn()} onClearPhoto={onClearPhoto} />);
  const image = () => screen.getByRole('img', { name: 'Image preview' });

  expect(image()).toHaveAttribute('src', savedPhoto);
  // The saved photo cannot be removed from here, so nothing suggests it.
  expect(screen.queryByRole('button', { name: 'Clear' })).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Upload image' }));
  confirmPhoto();
  expect(image()).toHaveAttribute('src', newPhoto);
  await user.click(screen.getByRole('button', { name: 'Clear' }));

  expect(image()).toHaveAttribute('src', savedPhoto);
  expect(onClearPhoto).toHaveBeenCalledOnce();
});
