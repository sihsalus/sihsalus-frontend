import { mockStudy } from '../../../test-utils/imaging';
import type { DicomStudy } from '../../types';
import { hasDifferentPatientData, needsComparisonReview, parseStudyComparison } from './study-comparison';

const buildStudy = (tags: Array<string>, linkStatus = 1): DicomStudy => ({
  ...mockStudy,
  linkStatus,
  comparisonResult: JSON.stringify({
    score: 60,
    differences: tags.map((tag) => ({ tag, fromOpenmrs: 'One', fromPacs: null })),
  }),
});

describe('study comparison', () => {
  it('reads what the server found different', () => {
    expect(parseStudyComparison(buildStudy(['PatientName']).comparisonResult)).toEqual({
      score: 60,
      differences: [{ tag: 'PatientName', fromOpenmrs: 'One', fromPacs: null }],
    });
  });

  it.each([
    undefined,
    null,
    '',
    'invalid',
    'null',
    '{}',
    '{"score":10,"differences":null}',
    '{"score":101,"differences":[]}',
  ])('rejects an unreadable comparison: %s', (comparisonResult) => {
    expect(parseStudyComparison(comparisonResult)).toBeNull();
    expect(needsComparisonReview({ ...mockStudy, linkStatus: 1, comparisonResult })).toBe(false);
  });

  it('asks for a review only of studies linked by the server with differences', () => {
    expect(needsComparisonReview(buildStudy(['StationName']))).toBe(true);
    expect(needsComparisonReview(buildStudy([]))).toBe(false);
    expect(needsComparisonReview(buildStudy(['StationName'], 0))).toBe(false);
    expect(needsComparisonReview(buildStudy(['StationName'], 2))).toBe(false);
  });

  it('separates the data that identify the patient from the technical ones', () => {
    expect(hasDifferentPatientData(buildStudy(['StationName', 'PatientName']))).toBe(true);
    expect(hasDifferentPatientData(buildStudy(['PatientBirthDate']))).toBe(true);
    expect(hasDifferentPatientData(buildStudy(['StationName', 'Modality']))).toBe(false);
    expect(hasDifferentPatientData(buildStudy(['PatientName'], 0))).toBe(false);
  });
});
