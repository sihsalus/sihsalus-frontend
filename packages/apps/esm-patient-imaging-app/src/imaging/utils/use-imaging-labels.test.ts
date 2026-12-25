import { renderHook } from '@testing-library/react';
import { mockRequest, mockSeries, mockStudy } from '../../../test-utils/imaging';
import { acquisitionModalities, requestPriorities } from '../../types';
import { useImagingLabels } from './use-imaging-labels';

const getLabels = () => renderHook(() => useImagingLabels()).result.current;

describe('useImagingLabels', () => {
  it('names every type of exam and priority that the forms offer', () => {
    const labels = getLabels();
    expect(acquisitionModalities.filter((code) => labels.modality(code) === code)).toEqual([]);
    expect(requestPriorities.filter((value) => labels.priority(value) === value)).toEqual([]);
  });

  it('does not confuse nuclear medicine with positron emission tomography', () => {
    const { modality } = getLabels();
    expect(modality('NM')).toBe('Nuclear medicine');
    expect(modality('PT')).toBe('Positron emission tomography');
  });

  it('shows unknown codes as received instead of hiding them', () => {
    const labels = getLabels();
    expect(labels.modality(' ECG ')).toBe('ECG');
    expect(labels.priority('custom')).toBe('custom');
    expect(labels.requestStatus('paused')).toBe('paused');
    expect(labels.stepStatus('paused')).toBe('paused');
    expect(labels.modality(null)).toBe('');
  });

  it('names the statuses written by old and current versions of the server', () => {
    const { requestStatus, stepStatus } = getLabels();
    expect(['progress', 'in progress', 'In Progress'].map(requestStatus)).toEqual(Array(3).fill('In progress'));
    expect(requestStatus('scheduled')).toBe('To be scheduled');
    expect(stepStatus('scheduled')).toBe('Scheduled');
    expect(stepStatus('in progress')).toBe('Being performed');
  });

  it('gives a name to requests, studies and series without description', () => {
    const { requestName, seriesName, studyName, studyNameWithDate } = getLabels();
    expect(requestName(mockRequest)).toBe('Knee X-ray');
    expect(requestName({ ...mockRequest, requestDescription: '' })).toBe('Request SYNTHETIC-1');
    expect(studyName({ ...mockStudy, studyDescription: ' ' })).toBe('Study without description');
    expect(studyNameWithDate(mockStudy)).toBe('Chest X-ray, 29-Aug-2025');
    expect(studyNameWithDate({ ...mockStudy, studyDate: null })).toBe('Chest X-ray');
    expect(seriesName({ ...mockSeries, seriesDescription: null })).toBe('Digital radiography');
    expect(seriesName({ ...mockSeries, seriesDescription: null, modality: null })).toBe('Series without description');
  });

  it('describes the data compared by the server in readable form', () => {
    const { comparisonField, comparisonValue } = getLabels();
    expect(comparisonField('PatientBirthDate')).toBe('Date of birth');
    expect(comparisonField('UnknownTag')).toBe('UnknownTag');
    expect(comparisonValue('PatientBirthDate', '20200131')).toBe('31-Jan-2020');
    expect(comparisonValue('PatientName', 'DOE^JANE')).toBe('DOE JANE');
    expect(comparisonValue('Modality', 'US')).toBe('Ultrasound');
    expect(comparisonValue('StationName', 'ROOM^1')).toBe('ROOM^1');
    expect(comparisonValue('PatientName', null)).toBe('');
  });
});
