import { showModal, type UploadedFile } from '@openmrs/esm-framework';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useFormProviderContext } from '../../../provider/form-provider';
import type { Attachment, FormField } from '../../../types';
import File from './file.component';

vi.mock('../../../provider/form-provider', () => ({ useFormProviderContext: vi.fn() }));

const field: FormField = {
  id: 'evidence',
  type: 'attachment',
  label: 'Evidence',
  questionOptions: { allowedFileTypes: ['pdf', 'jpg'], allowMultiple: true, rendering: 'file' },
};
const makeFile = (fileName: string, changes: Partial<Attachment> = {}): Attachment =>
  ({
    base64Content: 'data:image/jpeg;base64,c3ludGhldGlj',
    fileDescription: '',
    fileName,
    fileType: fileName.endsWith('.pdf') ? 'pdf' : 'image',
    ...changes,
  }) as Attachment;

function renderFiles(value: Array<Attachment>, sessionMode = 'edit') {
  const setFieldValue = vi.fn();
  vi.mocked(useFormProviderContext).mockReturnValue({ formFieldAdapters: {}, sessionMode } as never);
  render(<File errors={[]} field={field} setFieldValue={setFieldValue} value={value} warnings={[]} />);
  return { setFieldValue };
}

beforeEach(() => {
  vi.clearAllMocks();
});

it('adds all the files of the window to the ones that were already there', async () => {
  const { setFieldValue } = renderFiles([makeFile('first.jpg')]);

  await userEvent.setup().click(screen.getByRole('button', { name: /add file/i }));
  const props = vi.mocked(showModal).mock.lastCall?.[1] as { onFilesReady: (files: Array<UploadedFile>) => void };
  props.onFilesReady([makeFile('second.jpg'), makeFile('third.pdf')]);

  expect(setFieldValue.mock.lastCall?.[0].map(({ fileName }) => fileName)).toEqual([
    'first.jpg',
    'second.jpg',
    'third.pdf',
  ]);
});

it('removes the chosen file even when another one was removed before', async () => {
  const removedFile = makeFile('removed.jpg', { uuid: 'removed-uuid', voided: true });
  const { setFieldValue } = renderFiles([removedFile, makeFile('kept.jpg'), makeFile('report.pdf')]);

  expect(screen.queryByRole('button', { name: 'Remove file: removed.jpg' })).not.toBeInTheDocument();
  await userEvent.setup().click(screen.getByRole('button', { name: 'Remove file: report.pdf' }));

  expect(setFieldValue).toHaveBeenCalledWith([removedFile, expect.objectContaining({ fileName: 'kept.jpg' })]);
});

it('marks a saved file as removed instead of forgetting it', async () => {
  const { setFieldValue } = renderFiles([makeFile('saved.jpg', { uuid: 'saved-uuid' })]);

  await userEvent.setup().click(screen.getByRole('button', { name: 'Remove file: saved.jpg' }));

  expect(setFieldValue).toHaveBeenCalledWith([expect.objectContaining({ uuid: 'saved-uuid', voided: true })]);
});

it('does not offer changes while the form is only being read', () => {
  renderFiles([makeFile('saved.jpg'), makeFile('report.pdf')], 'view');

  expect(screen.getByRole('img', { name: 'saved.jpg' })).toBeInTheDocument();
  expect(screen.getByText('report.pdf')).toBeInTheDocument();
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
});
