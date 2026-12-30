import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { canSavePhotos, isPhoto, preparePhoto, UnreadableImageError } from './prepare-photo';

const permitted = ['pdf', 'jpg', 'jpeg', 'png'];
const jpegStart = [0xff, 0xd8];
const exifSegment = [0xff, 0xe1, 0x00, 0x04, 0x45, 0x78];
const jfifSegment = [0xff, 0xe0, 0x00, 0x04, 0x4a, 0x46];
const imageData = [0xff, 0xda, 0x00, 0x04, 0xff, 0xe1];

const bitmap = { close: vi.fn(), height: 480, width: 640 };
const context = { drawImage: vi.fn(), fillRect: vi.fn(), fillStyle: '', imageSmoothingQuality: 'low' };
const toBlob = vi.fn((callback: BlobCallback, type?: string) => callback(new Blob(['drawn'], { type })));

const jpeg = (segments: Array<number>, name = 'photo.jpg', type = 'image/jpeg') =>
  new File([new Uint8Array([...jpegStart, ...segments])], name, { type });

beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(bitmap, { height: 480, width: 640 });
  vi.stubGlobal(
    'createImageBitmap',
    vi.fn(async () => bitmap),
  );
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as unknown as null);
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(toBlob);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('preparePhoto', () => {
  it('leaves a small upright photo as it came', async () => {
    const photo = jpeg([...jfifSegment, ...imageData]);

    await expect(preparePhoto(photo, permitted)).resolves.toBe(photo);
    expect(context.drawImage).not.toHaveBeenCalled();
    expect(bitmap.close).toHaveBeenCalledOnce();
  });

  it('draws upright a photo that the phone saved with its rotation', async () => {
    // The browser already gives the size of the photo once it is turned.
    Object.assign(bitmap, { height: 1600, width: 1200 });

    const prepared = await preparePhoto(jpeg([...jfifSegment, ...exifSegment, ...imageData]), permitted);

    expect(context.drawImage).toHaveBeenCalledWith(bitmap, 0, 0, 1200, 1600);
    expect(prepared.name).toBe('photo.jpg');
    expect(prepared.type).toBe('image/jpeg');
    await expect(prepared.text()).resolves.toBe('drawn');
    expect(bitmap.close).toHaveBeenCalledOnce();
  });

  it('reduces a photo with many pixels and keeps its proportions', async () => {
    Object.assign(bitmap, { height: 3024, width: 4032 });

    await preparePhoto(jpeg(imageData), permitted);

    expect(context.drawImage).toHaveBeenCalledWith(bitmap, 0, 0, 2048, 1536);
  });

  it('draws again a heavy photo even if it has few pixels', async () => {
    const heavyPhoto = new File([new Uint8Array(1_000_001)], 'heavy.png', { type: 'image/png' });

    const prepared = await preparePhoto(heavyPhoto, permitted);

    expect(context.drawImage).toHaveBeenCalledWith(bitmap, 0, 0, 640, 480);
    expect(prepared.size).toBeLessThan(heavyPhoto.size);
  });

  it('changes a PNG to JPG over a white background, and its extension too', async () => {
    Object.assign(bitmap, { height: 100, width: 3000 });

    const prepared = await preparePhoto(new File(['png'], 'scan.PNG', { type: 'image/png' }), permitted);

    expect(context.fillStyle).toBe('#ffffff');
    expect(context.fillRect.mock.invocationCallOrder[0]).toBeLessThan(context.drawImage.mock.invocationCallOrder[0]);
    expect(prepared.name).toBe('scan.jpg');
    expect(prepared.type).toBe('image/jpeg');
  });

  it('keeps PNG when the server does not permit JPG', async () => {
    Object.assign(bitmap, { height: 100, width: 3000 });

    const prepared = await preparePhoto(new File(['png'], 'scan.png', { type: 'image/png' }), ['png']);

    expect(prepared.name).toBe('scan.png');
    expect(prepared.type).toBe('image/png');
  });

  it('keeps the dots that are part of the name', async () => {
    const prepared = await preparePhoto(jpeg(exifSegment, 'herida.brazo.23-12.jpg'), permitted);

    expect(prepared.name).toBe('herida.brazo.23-12.jpg');
  });

  it('gives its type to a photo that came without it', async () => {
    const prepared = await preparePhoto(jpeg(imageData, 'photo.jpeg', ''), permitted);

    expect(prepared.type).toBe('image/jpeg');
  });

  it('rejects a photo that the browser cannot open', async () => {
    vi.mocked(createImageBitmap).mockRejectedValueOnce(new Error('The source image could not be decoded.'));

    await expect(preparePhoto(jpeg(imageData), permitted)).rejects.toBeInstanceOf(UnreadableImageError);
  });

  it('rejects a photo that could not be drawn', async () => {
    toBlob.mockImplementationOnce((callback) => callback(null));

    await expect(preparePhoto(jpeg(exifSegment), permitted)).rejects.toBeInstanceOf(UnreadableImageError);
    expect(bitmap.close).toHaveBeenCalledOnce();
  });

  it.each([
    ['a PDF', new File(['%PDF-1.4'], 'report.pdf', { type: 'application/pdf' }), permitted],
    ['a photo where only documents are permitted', jpeg(exifSegment), ['pdf']],
  ])('does not touch %s', async (_, file, allowedExtensions) => {
    await expect(preparePhoto(file, allowedExtensions)).resolves.toBe(file);
    expect(createImageBitmap).not.toHaveBeenCalled();
  });
});

it('recognizes a photo by its type or by its extension', () => {
  expect(isPhoto(new File([], 'photo.JPEG'))).toBe(true);
  expect(isPhoto(new File([], 'photo', { type: 'image/png' }))).toBe(true);
  expect(isPhoto(new File([], 'photo.gif', { type: 'image/gif' }))).toBe(false);
  expect(isPhoto(new File([], 'report.pdf', { type: 'application/pdf' }))).toBe(false);
});

it('offers the camera only when a photo type is permitted', () => {
  expect(canSavePhotos(['pdf'])).toBe(false);
  expect(canSavePhotos(['pdf', 'jpeg'])).toBe(true);
  expect(canSavePhotos(['png'])).toBe(true);
});
