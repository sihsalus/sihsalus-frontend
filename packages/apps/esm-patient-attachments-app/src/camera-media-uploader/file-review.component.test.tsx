import { type UploadedFile } from '@openmrs/esm-framework';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CameraMediaUploaderContext from './camera-media-uploader-context.resources';
import FileReviewContainer from './file-review.component';

const clearData = vi.fn();
const closeModal = vi.fn();
const onCompletion = vi.fn();
const closeWithEscape = vi.fn();

const makeFile = (fileName: string, changes: Partial<UploadedFile> = {}): UploadedFile => ({
  base64Content: 'data:image/png;base64,c3ludGhldGlj',
  file: new File(['synthetic'], fileName),
  fileDescription: '',
  fileName,
  fileType: 'image',
  ...changes,
});

function Review({
  collectName = true,
  files,
  isUpload = true,
}: {
  collectName?: boolean;
  files: Array<UploadedFile>;
  isUpload?: boolean;
}) {
  const [filesToUpload, setFilesToUpload] = useState(files);

  return (
    <CameraMediaUploaderContext.Provider
      value={{
        allowedExtensions: ['pdf', 'jpg', 'png'],
        clearData,
        closeModal,
        collectDescription: collectName,
        collectName,
        filesToUpload,
        setFilesToUpload,
      }}
    >
      <FileReviewContainer isUpload={isUpload} onCompletion={onCompletion} />
    </CameraMediaUploaderContext.Provider>
  );
}

const nameField = () => screen.getByRole('textbox', { name: 'Image name' });
const descriptionField = () => screen.getByRole('textbox', { name: 'Image description' });
const confirm = () => screen.getByRole('button', { name: 'Add attachment' });
const waitForFile = (name: string) => waitFor(() => expect(nameField()).toHaveValue(name));
const waitForCompletedFiles = async () => {
  await waitFor(() => expect(onCompletion).toHaveBeenCalledOnce());
  return onCompletion.mock.calls[0][0] as Array<UploadedFile>;
};

beforeEach(() => {
  vi.clearAllMocks();
  // The modals of the framework close with the Escape that reaches the window.
  window.addEventListener('keydown', closeWithEscape);
});

afterEach(() => {
  window.removeEventListener('keydown', closeWithEscape);
});

describe('reviewing several files', () => {
  it('removes one file and sends the other two', async () => {
    const user = userEvent.setup();
    render(<Review files={['first.png', 'second.png', 'third.png'].map((name) => makeFile(name))} />);

    await user.click(confirm());
    await waitForFile('second');
    await user.click(screen.getByRole('button', { name: 'Remove this file' }));
    await waitForFile('third');
    expect(screen.getByText('(File 2 of 2)', { exact: false })).toBeInTheDocument();
    expect(onCompletion).not.toHaveBeenCalled();
    await user.click(confirm());

    const files = await waitForCompletedFiles();
    expect(files.map(({ fileName }) => fileName)).toEqual(['first.png', 'third.png']);
  });

  it('returns to the previous file after removing the last one, without sending anything', async () => {
    const user = userEvent.setup();
    render(<Review files={['first.png', 'second.png'].map((name) => makeFile(name))} />);

    await user.click(confirm());
    await waitForFile('second');
    await user.click(screen.getByRole('button', { name: 'Remove this file' }));

    await waitForFile('first');
    expect(onCompletion).not.toHaveBeenCalled();
    // The only file left is discarded with Cancel, which asks first.
    expect(screen.queryByRole('button', { name: 'Remove this file' })).not.toBeInTheDocument();
  });

  it('does not confirm the next file with the second click of a double click', async () => {
    const user = userEvent.setup();
    render(<Review files={['first.png', 'second.png'].map((name) => makeFile(name))} />);

    await user.click(confirm());
    await waitForFile('second');
    await act(async () => {
      fireEvent.click(confirm(), { detail: 2 });
    });

    expect(nameField()).toHaveValue('second');
    expect(onCompletion).not.toHaveBeenCalled();
  });
});

describe('leaving the review', () => {
  it('keeps what was typed when the file is not discarded', async () => {
    const user = userEvent.setup();
    render(<Review files={[makeFile('wound.png')]} />);
    await user.type(descriptionField(), 'Left arm');

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByText(/You have an unsaved attachment/)).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Image description' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Keep attachment' }));

    expect(descriptionField()).toHaveValue('Left arm');
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
    expect(closeModal).not.toHaveBeenCalled();
  });

  it.each([
    ['in the form', () => nameField()],
    ['on the image, which takes no focus', () => screen.getByRole('img', { name: 'Image preview' })],
  ])('asks before Escape closes the window when the last click was %s', async (_, getElement) => {
    const user = userEvent.setup();
    render(<Review files={[makeFile('wound.png')]} />);

    await user.click(getElement());
    await user.keyboard('{Escape}');
    expect(screen.getByText(/You have an unsaved attachment/)).toBeInTheDocument();
    await user.keyboard('{Escape}');

    expect(screen.queryByText(/You have an unsaved attachment/)).not.toBeInTheDocument();
    expect(nameField()).toHaveValue('wound');
    expect(closeWithEscape).not.toHaveBeenCalled();
    expect(closeModal).not.toHaveBeenCalled();
  });

  it('closes the window when the file is discarded', async () => {
    const user = userEvent.setup();
    render(<Review files={[makeFile('wound.png')]} />);

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await user.click(screen.getByRole('button', { name: 'Discard' }));

    expect(closeModal).toHaveBeenCalledOnce();
    expect(clearData).toHaveBeenCalledOnce();
    expect(onCompletion).not.toHaveBeenCalled();
  });
});

describe('the photo and its name', () => {
  it('returns to the camera to take the photo again', async () => {
    const user = userEvent.setup();
    render(<Review files={[makeFile('Photo 2026-12-23 10-30.jpg', { capturedFromWebcam: true })]} />);

    await user.click(screen.getByRole('button', { name: 'Take it again' }));

    expect(clearData).toHaveBeenCalledOnce();
  });

  it('does not offer to take again a file that was chosen', () => {
    render(<Review files={[makeFile('wound.png')]} />);

    expect(screen.queryByRole('button', { name: 'Take it again' })).not.toBeInTheDocument();
  });

  it.each([
    ['informe.final.pdf', 'informe final', 'informe final.pdf'],
    ['wound.png', 'wound.png', 'wound.png'],
    ['wound.png', 'wound 23.12', 'wound 23.12.png'],
  ])('keeps the extension of %s when the name is "%s"', async (fileName, typedName, savedName) => {
    const user = userEvent.setup();
    const isPdf = fileName.endsWith('.pdf');
    render(<Review files={[makeFile(fileName, { fileType: isPdf ? 'pdf' : 'image' })]} />);
    const field = screen.getByRole('textbox', { name: isPdf ? 'File name' : 'Image name' });

    await user.clear(field);
    await user.type(field, typedName);
    await user.click(confirm());

    const [file] = await waitForCompletedFiles();
    expect(file.fileName).toBe(savedName);
  });

  it('requires a name', async () => {
    const user = userEvent.setup();
    render(<Review files={[makeFile('wound.png')]} />);

    await user.clear(nameField());
    await user.click(confirm());

    expect(await screen.findByText('Name is required')).toBeInTheDocument();
    expect(onCompletion).not.toHaveBeenCalled();
  });

  it('only asks to confirm a photo that needs no name', async () => {
    const user = userEvent.setup();
    render(<Review collectName={false} files={[makeFile('photo.jpg')]} isUpload={false} />);

    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Use photo' }));

    await expect(waitForCompletedFiles()).resolves.toHaveLength(1);
  });
});
