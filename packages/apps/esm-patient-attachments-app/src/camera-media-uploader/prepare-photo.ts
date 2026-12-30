/** Longest side of a prepared photo. A photographed page can still be read at this size. */
const maxSidePx = 2048;
/** The server shrinks the images above 1.2 MB, so heavier photos are prepared here first. */
const maxUntouchedBytes = 1_000_000;
const jpegQuality = 0.85;
const exifSearchBytes = 64 * 1024;

export class UnreadableImageError extends Error {
  constructor(cause?: unknown) {
    super('The image could not be read.', { cause });
    this.name = 'UnreadableImageError';
  }
}

interface ImageOutput {
  extension: string;
  type: 'image/jpeg' | 'image/png';
}

function getImageOutput(allowedExtensions: Array<string>): ImageOutput | null {
  const jpegExtension = ['jpg', 'jpeg'].find((extension) => allowedExtensions.includes(extension));
  if (jpegExtension) {
    return { extension: jpegExtension, type: 'image/jpeg' };
  }
  return allowedExtensions.includes('png') ? { extension: 'png', type: 'image/png' } : null;
}

export function canSavePhotos(allowedExtensions: Array<string>): boolean {
  return getImageOutput(allowedExtensions) !== null;
}

export function isPhoto(file: File): boolean {
  return /^image\/(jpeg|png)$/i.test(file.type) || /\.(jpe?g|png)$/i.test(file.name);
}

/** Phones store the rotation and the place of the photo in an APP1 segment, before the image data. */
async function hasExif(file: File): Promise<boolean> {
  const view = new DataView(await file.slice(0, exifSearchBytes).arrayBuffer());
  if (view.byteLength < 2 || view.getUint16(0) !== 0xffd8) {
    return false;
  }

  let offset = 2;
  while (offset + 4 <= view.byteLength) {
    const marker = view.getUint16(offset);
    if (marker === 0xffe1) {
      return true;
    }
    if ((marker & 0xff00) !== 0xff00 || marker === 0xffda) {
      return false;
    }
    offset += 2 + view.getUint16(offset + 2);
  }
  return false;
}

/** Draws a photo or a camera frame into a new file whose extension matches its content. */
export async function createPhotoFile(
  source: CanvasImageSource,
  size: { width: number; height: number },
  name: string,
  allowedExtensions: Array<string>,
): Promise<File> {
  const output = getImageOutput(allowedExtensions);
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!output || !context || !size.width || !size.height) {
    throw new UnreadableImageError();
  }

  const scale = Math.min(1, maxSidePx / Math.max(size.width, size.height));
  canvas.width = Math.max(1, Math.round(size.width * scale));
  canvas.height = Math.max(1, Math.round(size.height * scale));
  // JPEG has no transparency: without a background, the clear areas of a PNG turn black.
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingQuality = 'high';
  context.drawImage(source, 0, 0, canvas.width, canvas.height);

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, output.type, jpegQuality);
  });
  if (!blob) {
    throw new UnreadableImageError();
  }
  return new File([blob], `${name}.${output.extension}`, { type: output.type });
}

/**
 * Prepares a photo before it is reviewed or sent.
 *
 * - The server ignores the rotation that phones store in the file, so a portrait
 *   photo would be saved on its side. Here it is drawn upright.
 * - Phone photos weigh 5 to 12 MB. They are reduced so they can be sent.
 * - Drawing the photo again also drops the place where it was taken.
 *
 * Any other file, and a photo that needs none of this, is returned as it came.
 */
export async function preparePhoto(file: File, allowedExtensions: Array<string>): Promise<File> {
  if (!isPhoto(file) || !canSavePhotos(allowedExtensions) || typeof createImageBitmap !== 'function') {
    return file;
  }

  let bitmap: ImageBitmap;
  try {
    // The rotation stored in the file is applied by default.
    bitmap = await createImageBitmap(file);
  } catch (error) {
    throw new UnreadableImageError(error);
  }

  try {
    const isLarge = file.size > maxUntouchedBytes || Math.max(bitmap.width, bitmap.height) > maxSidePx;
    // The server files a photo without its type as a document.
    if (!isLarge && file.type && !(await hasExif(file))) {
      return file;
    }
    return await createPhotoFile(bitmap, bitmap, file.name.replace(/\.[^.]+$/, ''), allowedExtensions);
  } finally {
    bitmap.close();
  }
}
