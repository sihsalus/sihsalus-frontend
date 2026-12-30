import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { type AttachmentTableData } from '../utils';
import AttachmentPreview from './attachment-preview.component';

const onClosePreview = vi.fn();
const onDeleteAttachment = vi.fn();
const pdf: AttachmentTableData = {
  bytesContentFamily: 'PDF',
  bytesMimeType: 'application/pdf',
  dateTime: '23-Dec-2026',
  dateTimeValue: '2026-12-23T10:00:00.000-0500',
  description: 'Synthetic report',
  filename: 'clinical-document',
  id: 'attachment-uuid',
  originalFilename: 'clinical-document.pdf',
  src: '/openmrs/ws/rest/v1/attachment/attachment-uuid/bytes',
};
const image: AttachmentTableData = {
  ...pdf,
  bytesContentFamily: 'IMAGE',
  bytesMimeType: 'image/jpeg',
  filename: 'wound',
  originalFilename: 'wound.jpg',
};

beforeEach(() => {
  vi.clearAllMocks();
});

it('opens a PDF in its own tab, isolated from the clinical page', () => {
  const { container } = render(<AttachmentPreview attachmentToPreview={pdf} onClosePreview={onClosePreview} />);

  const link = screen.getByRole('link', { name: 'Open the PDF in another tab' });
  expect(link).toHaveAttribute('href', pdf.src);
  expect(link).toHaveAttribute('target', '_blank');
  expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  expect(container.querySelector('iframe, embed, object')).toBeNull();
});

it('downloads the file with its extension', () => {
  render(<AttachmentPreview attachmentToPreview={pdf} onClosePreview={onClosePreview} />);

  const link = screen.getByRole('link', { name: 'Download' });
  expect(link).toHaveAttribute('href', pdf.src);
  expect(link).toHaveAttribute('download', 'clinical-document.pdf');
});

it('shows an image with its description and a link to its full size', () => {
  render(<AttachmentPreview attachmentToPreview={image} onClosePreview={onClosePreview} />);

  expect(screen.getByRole('dialog', { name: 'Attachment preview' })).toBeInTheDocument();
  expect(screen.getByRole('img', { name: 'wound' })).toHaveAttribute('src', image.src);
  expect(screen.getByText('Synthetic report')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Open full size in another tab' })).toHaveAttribute('href', image.src);
});

it('closes with its button', async () => {
  const user = userEvent.setup();
  render(<AttachmentPreview attachmentToPreview={image} onClosePreview={onClosePreview} />);

  await user.click(screen.getByRole('button', { name: 'Close preview' }));

  expect(onClosePreview).toHaveBeenCalledOnce();
});

it('closes before asking to confirm the deletion', async () => {
  const user = userEvent.setup();
  render(
    <AttachmentPreview
      attachmentToPreview={image}
      onClosePreview={onClosePreview}
      onDeleteAttachment={onDeleteAttachment}
    />,
  );

  await user.click(screen.getByRole('button', { name: /^Delete/ }));

  expect(onDeleteAttachment).toHaveBeenCalledWith(image);
  expect(onClosePreview.mock.invocationCallOrder[0]).toBeLessThan(onDeleteAttachment.mock.invocationCallOrder[0]);
});

it('does not offer to delete to people who can only read', () => {
  render(<AttachmentPreview attachmentToPreview={image} onClosePreview={onClosePreview} />);

  expect(screen.queryByRole('button', { name: /^Delete/ })).not.toBeInTheDocument();
});
