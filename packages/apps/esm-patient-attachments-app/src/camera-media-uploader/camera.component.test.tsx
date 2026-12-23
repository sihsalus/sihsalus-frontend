import { useConfig } from '@openmrs/esm-framework';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CameraComponent from './camera.component';
import CameraMediaUploaderContext from './camera-media-uploader-context.resources';

const getUserMedia = vi.fn();
const enumerateDevices = vi.fn();
const setFilesToUpload = vi.fn();
const drawImage = vi.fn();

function makeStream(deviceId = 'rear') {
  const track = {
    addEventListener: vi.fn(),
    getSettings: () => ({ deviceId }),
    stop: vi.fn(),
  };
  return { stream: { getTracks: () => [track], getVideoTracks: () => [track] } as unknown as MediaStream, track };
}

const cameraError = (name: string) => Object.assign(new Error('private device detail'), { name });
const cameras = (...deviceIds: Array<string>) => deviceIds.map((deviceId) => ({ deviceId, kind: 'videoinput' }));
const setMediaDevices = (value: unknown) =>
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value });

function renderCamera() {
  return render(
    <CameraMediaUploaderContext.Provider value={{ allowedExtensions: ['pdf', 'jpg', 'png'], setFilesToUpload }}>
      <CameraComponent />
    </CameraMediaUploaderContext.Provider>,
  );
}

/** The browser announces the size of the image when the camera starts to send it. */
async function startVideo(size = { height: 1080, width: 1920 }) {
  await waitFor(() => expect(getUserMedia).toHaveBeenCalled());
  const video = screen.getByLabelText<HTMLVideoElement>('Camera preview');
  Object.defineProperty(video, 'videoWidth', { configurable: true, value: size.width });
  Object.defineProperty(video, 'videoHeight', { configurable: true, value: size.height });
  fireEvent.loadedMetadata(video);
  return video;
}

beforeEach(() => {
  vi.clearAllMocks();
  getUserMedia.mockReset();
  getUserMedia.mockResolvedValue(makeStream().stream);
  enumerateDevices.mockReset();
  enumerateDevices.mockResolvedValue(cameras('rear'));
  setMediaDevices({ enumerateDevices, getUserMedia });
  vi.mocked(useConfig).mockReturnValue({ maxFileSize: 5 });
  // happy-dom has no camera and does not draw or decode photos.
  Object.defineProperty(HTMLMediaElement.prototype, 'srcObject', { configurable: true, value: null, writable: true });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    drawImage,
    fillRect: vi.fn(),
  } as unknown as null);
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback, type) =>
    callback(new Blob(['photo'], { type })),
  );
  vi.stubGlobal(
    'createImageBitmap',
    vi.fn(async () => ({ close: vi.fn(), height: 1080, width: 1920 })),
  );
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('taking a photo', () => {
  it('opens the rear camera and sends the photo to review with the date in its name', async () => {
    const user = userEvent.setup();
    renderCamera();

    expect(screen.getByText('Opening the camera')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Take photo' })).toBeDisabled();
    const video = await startVideo();
    expect(screen.queryByText('Opening the camera')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Take photo' }));

    await waitFor(() => expect(setFilesToUpload).toHaveBeenCalledOnce());
    expect(getUserMedia).toHaveBeenCalledWith({
      audio: false,
      video: { facingMode: { ideal: 'environment' }, height: { ideal: 1080 }, width: { ideal: 1920 } },
    });
    expect(drawImage).toHaveBeenCalledWith(video, 0, 0, 1920, 1080);
    expect(setFilesToUpload).toHaveBeenCalledWith([
      expect.objectContaining({
        base64Content: expect.stringMatching(/^data:image\/jpeg;base64,/),
        capturedFromWebcam: true,
        fileName: expect.stringMatching(/^Photo \d{4}-\d{2}-\d{2} \d{2}-\d{2}\.jpg$/),
        fileType: 'image',
      }),
    ]);
  });

  it('changes to the other camera and turns off the first one', async () => {
    const user = userEvent.setup();
    const rear = makeStream('rear');
    getUserMedia.mockResolvedValueOnce(rear.stream).mockResolvedValueOnce(makeStream('front').stream);
    enumerateDevices.mockResolvedValue([{ deviceId: 'microphone', kind: 'audioinput' }, ...cameras('rear', 'front')]);
    renderCamera();

    await user.click(await screen.findByRole('button', { name: 'Switch camera' }));

    await waitFor(() => expect(getUserMedia).toHaveBeenCalledTimes(2));
    expect(getUserMedia).toHaveBeenLastCalledWith(
      expect.objectContaining({ video: expect.objectContaining({ deviceId: { exact: 'front' } }) }),
    );
    expect(rear.track.stop).toHaveBeenCalledOnce();
  });

  it('does not offer to change the camera when there is only one', async () => {
    renderCamera();
    await startVideo();

    await waitFor(() => expect(enumerateDevices).toHaveBeenCalled());
    expect(screen.queryByRole('button', { name: 'Switch camera' })).not.toBeInTheDocument();
  });

  it('turns off the camera when the window closes', async () => {
    const { stream, track } = makeStream();
    getUserMedia.mockResolvedValue(stream);
    const { unmount } = renderCamera();
    await startVideo();

    unmount();

    expect(track.stop).toHaveBeenCalledOnce();
  });

  it('turns off a camera that is permitted after the window closes', async () => {
    const { stream, track } = makeStream();
    let permit: (value: MediaStream) => void = () => {};
    getUserMedia.mockReturnValue(
      new Promise<MediaStream>((resolve) => {
        permit = resolve;
      }),
    );
    const { unmount } = renderCamera();
    unmount();

    await act(async () => permit(stream));

    expect(track.stop).toHaveBeenCalledOnce();
  });
});

describe('when the camera cannot be used', () => {
  it.each([
    ['NotAllowedError', /Allow this site to use the camera/],
    ['NotFoundError', /No camera was found/],
    ['NotReadableError', /Close other programs that use it/],
    ['TypeError', /The camera could not be opened/],
  ])('explains what to do after %s', async (name, explanation) => {
    getUserMedia.mockRejectedValue(cameraError(name));
    renderCamera();

    expect(await screen.findByText(explanation)).toBeInTheDocument();
    expect(screen.queryByText(/private device detail/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Take photo' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Take or choose a photo' })).toBeEnabled();
  });

  it('opens the camera after the permission is given', async () => {
    const user = userEvent.setup();
    getUserMedia.mockRejectedValueOnce(cameraError('NotAllowedError'));
    renderCamera();

    await user.click(await screen.findByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(getUserMedia).toHaveBeenCalledTimes(2));
    await startVideo();

    expect(screen.queryByText(/Allow this site to use the camera/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Take photo' })).toBeEnabled();
  });

  it('explains that the address is not secure and does not offer to try again', async () => {
    setMediaDevices(undefined);
    renderCamera();

    expect(await screen.findByText(/it is not secure \(https\)/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Take or choose a photo' })).toBeEnabled();
  });

  it('takes the photo with the camera of the phone', async () => {
    setMediaDevices(undefined);
    const { container } = renderCamera();
    await screen.findByText(/it is not secure/);
    const input = container.querySelector<HTMLInputElement>('input[type="file"]');
    expect(input).toHaveAttribute('accept', 'image/*');
    expect(input).toHaveAttribute('capture', 'environment');

    fireEvent.change(input, { target: { files: [new File(['photo'], 'image.jpg', { type: 'image/jpeg' })] } });

    await waitFor(() =>
      expect(setFilesToUpload).toHaveBeenCalledWith([
        expect.objectContaining({ capturedFromWebcam: true, fileName: 'image.jpg' }),
      ]),
    );
  });

  it('explains why the photo of the phone cannot be used', async () => {
    setMediaDevices(undefined);
    const { container } = renderCamera();
    await screen.findByText(/it is not secure/);

    fireEvent.change(container.querySelector('input[type="file"]'), {
      target: { files: [new File(['photo'], 'IMG_0001.HEIC', { type: 'image/heic' })] },
    });

    expect(await screen.findByText(/"IMG_0001.HEIC" is in the iPhone HEIC format/)).toBeInTheDocument();
    expect(setFilesToUpload).not.toHaveBeenCalled();
  });

  it('reports a camera that is disconnected while it is open', async () => {
    const { stream, track } = makeStream();
    getUserMedia.mockResolvedValue(stream);
    renderCamera();
    await startVideo();
    await waitFor(() => expect(track.addEventListener).toHaveBeenCalledWith('ended', expect.any(Function)));

    act(() => track.addEventListener.mock.calls[0][1]());

    expect(screen.getByText(/The camera does not respond/)).toBeInTheDocument();
  });

  it('reports a photo that could not be taken', async () => {
    const user = userEvent.setup();
    vi.mocked(HTMLCanvasElement.prototype.toBlob).mockImplementation((callback) => callback(null));
    renderCamera();
    await startVideo();

    await user.click(screen.getByRole('button', { name: 'Take photo' }));

    expect(await screen.findByText(/The camera could not be opened/)).toBeInTheDocument();
    expect(setFilesToUpload).not.toHaveBeenCalled();
  });
});
