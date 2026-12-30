import { type UploadedFile } from '@openmrs/esm-framework';
import { readFileAsString } from '../utils';
import { isPhoto, preparePhoto } from './prepare-photo';

export type SelectionProblem =
  | { kind: 'severalFiles' | 'unavailable' | 'unreadable' }
  | { kind: 'empty' | 'heic' | 'tooLarge' | 'unsupported'; fileName: string };

export class SelectionError extends Error {
  readonly problem: SelectionProblem;

  constructor(problem: SelectionProblem) {
    super(`The selection was rejected: ${problem.kind}`);
    this.name = 'SelectionError';
    this.problem = problem;
  }
}

export interface SelectionRules {
  allowedExtensions: Array<string>;
  maxFileSizeMb: number;
  multipleFiles?: boolean;
}

export function isAllowedAttachmentFileName(fileName: string, allowedFileExtensions: Array<string>): boolean {
  const extensionSeparator = fileName.lastIndexOf('.');
  if (extensionSeparator <= 0 || extensionSeparator === fileName.length - 1 || !allowedFileExtensions.length) {
    return false;
  }

  const fileExtension = fileName.slice(extensionSeparator + 1).toLowerCase();
  return allowedFileExtensions.includes(fileExtension);
}

export function getEffectiveMaxFileSizeMb(configuredMaxFileSize: number, override?: number): number {
  return typeof override === 'number' && Number.isFinite(override) && override > 0 ? override : configuredMaxFileSize;
}

function assertFileCanBeUsed(file: File, allowedExtensions: Array<string>) {
  if (!isAllowedAttachmentFileName(file.name, allowedExtensions)) {
    const isHeic = /\.(heic|heif)$/i.test(file.name) || /^image\/hei[cf]$/i.test(file.type);
    throw new SelectionError({ kind: isHeic ? 'heic' : 'unsupported', fileName: file.name });
  }
  if (file.size === 0) {
    throw new SelectionError({ kind: 'empty', fileName: file.name });
  }
}

function getFileType(file: File): string {
  if (file.type.startsWith('image/') || isPhoto(file)) {
    return 'image';
  }
  return file.type === 'application/pdf' ? 'pdf' : 'other';
}

/**
 * Checks and reads everything that was selected. If one file cannot be used the
 * whole selection is rejected, so nothing is left out without the user knowing.
 */
export async function readSelection(files: Array<File>, rules: SelectionRules): Promise<Array<UploadedFile>> {
  if (!rules.allowedExtensions.length) {
    throw new SelectionError({ kind: 'unavailable' });
  }
  if (!rules.multipleFiles && files.length > 1) {
    throw new SelectionError({ kind: 'severalFiles' });
  }
  for (const file of files) {
    assertFileCanBeUsed(file, rules.allowedExtensions);
  }

  try {
    const preparedFiles: Array<File> = [];
    for (const file of files) {
      // One at a time: an open phone photo takes about 50 MB of memory.
      const preparedFile = await preparePhoto(file, rules.allowedExtensions);
      if (preparedFile.size > rules.maxFileSizeMb * 1024 * 1024) {
        throw new SelectionError({ kind: 'tooLarge', fileName: file.name });
      }
      preparedFiles.push(preparedFile);
    }

    return await Promise.all(
      preparedFiles.map(async (file) => ({
        base64Content: await readFileAsString(file),
        file,
        fileName: file.name,
        fileType: getFileType(file),
        fileDescription: '',
        status: 'uploading' as const,
      })),
    );
  } catch (error) {
    throw error instanceof SelectionError ? error : new SelectionError({ kind: 'unreadable' });
  }
}
