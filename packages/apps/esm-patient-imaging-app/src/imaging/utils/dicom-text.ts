import type { TFunction } from 'i18next';
import { z } from 'zod';

/** DICOM SH, such as request numbers, rooms and stations. */
export const dicomShortTextLength = 16;
/** DICOM LO and PN, such as exams and people. */
export const dicomTextLength = 64;

/** The imaging server rejects longer texts and backslashes, which separate values in DICOM. */
export function dicomText(t: TFunction, maxLength: number) {
  return z
    .string()
    .trim()
    .max(maxLength, t('dicomFieldLength', 'Use at most {{count}} characters', { count: maxLength }))
    .regex(/^[^\\]*$/, t('dicomBackslash', 'Do not use the \\ character'));
}
