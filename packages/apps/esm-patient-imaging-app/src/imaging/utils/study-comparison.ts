import { z } from 'zod';
import type { DicomStudy } from '../../types';

const studyComparisonSchema = z.object({
  score: z.number().min(0).max(100),
  differences: z.array(
    z.object({
      tag: z.string(),
      fromOpenmrs: z.string().nullable(),
      fromPacs: z.string().nullable(),
    }),
  ),
});

/** The imaging server links a study received for a request even when some of their data differ. */
const linkedWithDifferences = 1;

const patientTags = ['PatientName', 'PatientBirthDate'];

/** How a received study compares with its request, or `null` when the server sent nothing readable. */
export function parseStudyComparison(comparisonResult?: string | null) {
  try {
    const comparison = studyComparisonSchema.safeParse(JSON.parse(comparisonResult));
    return comparison.success ? comparison.data : null;
  } catch {
    return null;
  }
}

export function needsComparisonReview({ linkStatus, comparisonResult }: DicomStudy): boolean {
  return linkStatus === linkedWithDifferences && !!parseStudyComparison(comparisonResult)?.differences.length;
}

export function hasDifferentPatientData(study: DicomStudy): boolean {
  return (
    needsComparisonReview(study) &&
    parseStudyComparison(study.comparisonResult).differences.some(({ tag }) => patientTags.includes(tag))
  );
}
