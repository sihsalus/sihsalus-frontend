import { beforeEach, describe, expect, it, vi } from 'vitest';
import { preparePhoto, UnreadableImageError } from './prepare-photo';
import { getEffectiveMaxFileSizeMb, isAllowedAttachmentFileName, readSelection } from './select-files';

vi.mock('./prepare-photo', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./prepare-photo')>()),
  preparePhoto: vi.fn(),
}));

describe('isAllowedAttachmentFileName', () => {
  const allowedExtensions = ['pdf', 'jpg', 'jpeg', 'png'];

  it.each(['document.PDF', 'photo.jpg', 'scan.jpeg', 'image.png'])(
    'accepts an explicitly allowed extension: %s',
    (fileName) => {
      expect(isAllowedAttachmentFileName(fileName, allowedExtensions)).toBe(true);
    },
  );

  it.each(['pdf', '.pdf', 'document', 'document.pdf.exe', 'document.html', 'document.pdf.'])(
    'rejects missing, ambiguous, or disallowed extensions: %s',
    (fileName) => {
      expect(isAllowedAttachmentFileName(fileName, allowedExtensions)).toBe(false);
    },
  );

  it('fails closed when no extensions are configured', () => {
    expect(isAllowedAttachmentFileName('document.pdf', [])).toBe(false);
  });
});

describe('getEffectiveMaxFileSizeMb', () => {
  it('uses a positive workflow-specific override', () => {
    expect(getEffectiveMaxFileSizeMb(1, 5)).toBe(5);
  });

  it.each([undefined, 0, -1, Number.NaN])('falls back to configuration for an invalid override: %s', (override) => {
    expect(getEffectiveMaxFileSizeMb(1, override)).toBe(1);
  });
});

describe('readSelection', () => {
  const rules = { allowedExtensions: ['pdf', 'jpg', 'png'], maxFileSizeMb: 1, multipleFiles: true };
  const image = (name: string) => new File(['image'], name, { type: 'image/png' });
  const pdf = (name: string, bytes = 10) => new File([new Uint8Array(bytes)], name, { type: 'application/pdf' });

  beforeEach(() => {
    vi.mocked(preparePhoto).mockReset();
    vi.mocked(preparePhoto).mockImplementation(async (file) => file);
  });

  it('reads photos and documents in the order they were selected', async () => {
    const selection = await readSelection([image('first.png'), pdf('second.pdf'), image('third.png')], rules);

    expect(selection.map(({ fileName, fileType }) => [fileName, fileType])).toEqual([
      ['first.png', 'image'],
      ['second.pdf', 'pdf'],
      ['third.png', 'image'],
    ]);
    expect(selection[0].base64Content).toBe('data:image/png;base64,aW1hZ2U=');
  });

  it('keeps two files that have the same name', async () => {
    const selection = await readSelection([image('image.png'), image('image.png')], rules);

    expect(selection).toHaveLength(2);
  });

  it.each([
    ['no permitted type is configured', [image('a.png')], { allowedExtensions: [] }, { kind: 'unavailable' }],
    [
      'only one file is permitted',
      [image('a.png'), image('b.png')],
      { multipleFiles: false },
      { kind: 'severalFiles' },
    ],
    [
      'one file has another type',
      [image('a.png'), new File(['x'], 'b.html')],
      {},
      { kind: 'unsupported', fileName: 'b.html' },
    ],
    ['an iPhone photo is HEIC', [new File(['x'], 'IMG_1.HEIC')], {}, { kind: 'heic', fileName: 'IMG_1.HEIC' }],
    ['one file is empty', [image('a.png'), new File([], 'b.png')], {}, { kind: 'empty', fileName: 'b.png' }],
    [
      'one document is too large',
      [image('a.png'), pdf('b.pdf', 1024 * 1024 + 1)],
      {},
      { kind: 'tooLarge', fileName: 'b.pdf' },
    ],
  ])('rejects the whole selection when %s', async (_, files, changedRules, problem) => {
    await expect(readSelection(files, { ...rules, ...changedRules })).rejects.toMatchObject({ problem });
  });

  it('accepts a phone photo that exceeds the limit once it is reduced', async () => {
    const phonePhoto = new File([new Uint8Array(3 * 1024 * 1024)], 'phone.jpg', { type: 'image/jpeg' });
    const reducedPhoto = new File(['reduced'], 'phone.jpg', { type: 'image/jpeg' });
    vi.mocked(preparePhoto).mockResolvedValueOnce(reducedPhoto);

    const [selected] = await readSelection([phonePhoto], rules);

    expect(selected.file).toBe(reducedPhoto);
  });

  it('rejects the selection without technical details when a photo is damaged', async () => {
    vi.mocked(preparePhoto).mockRejectedValueOnce(new UnreadableImageError(new Error('private detail')));

    await expect(readSelection([image('damaged.png')], rules)).rejects.toMatchObject({
      message: expect.not.stringContaining('private detail'),
      problem: { kind: 'unreadable' },
    });
  });

  it('opens one photo at a time', async () => {
    let openPhotos = 0;
    let mostOpenPhotos = 0;
    vi.mocked(preparePhoto).mockImplementation(async (file) => {
      openPhotos += 1;
      mostOpenPhotos = Math.max(mostOpenPhotos, openPhotos);
      await Promise.resolve();
      openPhotos -= 1;
      return file;
    });

    await readSelection([image('a.png'), image('b.png'), image('c.png')], rules);

    expect(mostOpenPhotos).toBe(1);
  });
});
