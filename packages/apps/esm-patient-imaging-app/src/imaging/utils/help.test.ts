import type { Session } from '@openmrs/esm-framework';
import { mockRequest } from '../../../test-utils/imaging';
import { acquisitionModalities } from '../../types';
import {
  buildOhifViewerUrl,
  buildOrthancStudyUrl,
  compareDicomNumbers,
  compareStudyDates,
  formatDicomDate,
  formatDicomDatetime,
  formatDicomPersonName,
  generateAccessionNumber,
  getOrthancPublicRoot,
  getRequestedExam,
  getSignedInName,
  normalizeRequestStatus,
  parseDicomDate,
  toDicomDate,
  toDicomTime,
  withCount,
} from './help';

describe('DICOM worklist values', () => {
  it('offers valid and unique modality codes', () => {
    expect(new Set(acquisitionModalities).size).toBe(acquisitionModalities.length);
    expect(acquisitionModalities.every((code) => /^[A-Z0-9_]{1,16}$/.test(code))).toBe(true);
  });

  it('uses DA8 for future dates, and SH16 for accession numbers', () => {
    expect(toDicomDate(new Date(2030, 0, 2))).toBe('20300102');
    expect(generateAccessionNumber()).toMatch(/^[A-F0-9]{16}$/);
    expect(() => toDicomDate(new Date('invalid'))).toThrow();
  });

  it.each([
    ['00:00', '000000'],
    ['12:00', '120000'],
    ['13:05', '130500'],
    ['23:59', '235900'],
  ])('converts %s to TM', (time, expected) => {
    expect(toDicomTime(time)).toBe(expected);
  });

  it.each(['24:00', '10:60', '1:5', '', 'NaN:12'])('rejects invalid time %s', (time) => {
    expect(() => toDicomTime(time)).toThrow();
  });
});

describe('DICOM values shown to people', () => {
  it.each(['20250829', '2025-08-29', '2025.08.29', '2025-08-29T00:00:00.000-0500'])('reads the date %s', (date) => {
    expect(parseDicomDate(date)).toEqual(new Date(2025, 7, 29));
    expect(formatDicomDate(date)).toBe('29-Aug-2025');
  });

  it.each(['20250230', '20251301', '2025', '202508291', 'soon'])('shows the unreadable date %s as received', (date) => {
    expect(parseDicomDate(date)).toBeNull();
    expect(formatDicomDate(date)).toBe(date);
  });

  it('shows nothing for a missing date', () => {
    expect(formatDicomDate(null)).toBe('');
    expect(formatDicomDate(undefined)).toBe('');
    expect(formatDicomDatetime(null, null)).toBe('');
  });

  it.each(['143000', '14:30', '1430', '143000.000000'])('adds the time %s to a date', (time) => {
    expect(formatDicomDatetime('20250830', time)).toMatch(/^30-Aug-2025, 02:30\sPM$/);
  });

  it('does not invent a time that was not received', () => {
    expect(formatDicomDatetime('20250830', '')).toBe('30-Aug-2025');
  });

  it('sorts studies from the newest to the oldest, and those without date last', () => {
    const dates = ['20240115', '', '20250829', 'unknown', '2025-01-31'];
    expect(
      dates
        .map((studyDate) => ({ studyDate }))
        .sort(compareStudyDates)
        .map(({ studyDate }) => studyDate),
    ).toEqual(['20250829', '2025-01-31', '20240115', '', 'unknown']);
  });

  it('sorts numbers by value, and missing ones last', () => {
    expect(['10', null, '2', '1'].sort(compareDicomNumbers)).toEqual(['1', '2', '10', null]);
  });

  it.each([
    ['DOE^JANE^MARY', 'DOE JANE MARY'],
    ['DOE^JANE=IDEOGRAPHIC', 'DOE JANE'],
    ['DOE^^', 'DOE'],
    [null, ''],
  ])('reads the person name %s', (name, expected) => {
    expect(formatDicomPersonName(name)).toBe(expected);
  });
});

describe('values suggested to people', () => {
  const buildSession = (display?: string) => ({ user: { person: { display } } }) as Session;

  it('suggests the signed-in person only when the name fits in DICOM', () => {
    expect(getSignedInName(buildSession(' Synthetic clinician '))).toBe('Synthetic clinician');
    expect(getSignedInName(buildSession('N'.repeat(65)))).toBe('');
    expect(getSignedInName(buildSession())).toBe('');
    expect(getSignedInName(null)).toBe('');
  });

  it('ignores the requesting physician returned as the requested exam', () => {
    expect(getRequestedExam(mockRequest)).toBe('Knee X-ray');
    expect(getRequestedExam({ ...mockRequest, requestDescription: ` ${mockRequest.requestingPhysician} ` })).toBe('');
    expect(getRequestedExam({ ...mockRequest, requestDescription: null })).toBe('');
  });
});

describe('explicit imaging server mapping', () => {
  beforeEach(() => vi.stubGlobal('location', { origin: 'https://synthetic.example' }));
  afterEach(() => vi.unstubAllGlobals());

  it('opens OHIF only for the proxy served by the local viewer', () => {
    const config = {
      id: 9,
      orthancBaseUrl: 'http://orthanc:8042',
      orthancProxyUrl: 'https://synthetic.example/orthanc/',
    };
    expect(buildOhifViewerUrl([{ code: 'StudyInstanceUIDs', value: '1.2.3' }], config)).toBe(
      'https://synthetic.example/imaging/viewer?StudyInstanceUIDs=1.2.3',
    );
    expect(buildOhifViewerUrl([], { ...config, orthancProxyUrl: 'https://another.example/orthanc' })).toBe('');
    expect(buildOhifViewerUrl([], { ...config, orthancProxyUrl: undefined })).toBe('');
  });

  it('preserves an explicit remote proxy instead of silently choosing a different PACS', () => {
    expect(
      getOrthancPublicRoot({
        id: 1,
        orthancBaseUrl: 'http://orthanc:8042',
        orthancProxyUrl: 'https://another.example/pacs',
      }),
    ).toBe('https://another.example/pacs');
  });

  it.each([
    'javascript:alert(1)',
    'https://user:password@synthetic.example/orthanc',
    'https://synthetic.example/orthanc?token=hidden',
    'invalid',
  ])('rejects unsafe or ambiguous proxy mappings', (orthancProxyUrl) => {
    expect(getOrthancPublicRoot({ id: 1, orthancBaseUrl: 'http://orthanc:8042', orthancProxyUrl })).toBe('');
  });

  it('opens one study in Orthanc and escapes its identifier', () => {
    const config = {
      id: 1,
      orthancBaseUrl: 'http://orthanc:8042',
      orthancProxyUrl: 'https://synthetic.example/orthanc/',
    };
    expect(buildOrthancStudyUrl(config, '1.2.3&other=1')).toBe(
      'https://synthetic.example/orthanc/ui/app/#/filtered-studies?StudyInstanceUID=1.2.3%26other%3D1&expand=series',
    );
    expect(buildOrthancStudyUrl({ ...config, orthancProxyUrl: undefined }, '1.2.3')).toBe('');
  });
});

describe('withCount', () => {
  it('says how many items a tab has, once they are known and there is some', () => {
    expect(withCount('To report', ['first', 'second'])).toBe('To report (2)');
    expect(withCount('To report', [])).toBe('To report');
    expect(withCount('To report', undefined)).toBe('To report');
  });
});

describe('normalizeRequestStatus', () => {
  it.each([
    ['progress', 'progress'],
    ['in progress', 'progress'],
    [' In Progress ', 'progress'],
    ['completed', 'completed'],
    ['SCHEDULED', 'scheduled'],
    ['', ''],
    [null, ''],
    [undefined, ''],
  ])('maps %s to %s', (status, expected) => {
    expect(normalizeRequestStatus(status)).toBe(expected);
  });
});
