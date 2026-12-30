export interface DicomStudy {
  id: number;
  studyInstanceUID: string;
  orthancStudyUID: string;
  orthancConfiguration: OrthancConfiguration;
  patientName: string;
  mrsPatientUuid: string;
  studyDate: string;
  studyDescription: string;
  gender?: string;
  linkStatus?: number;
  /** JSON with the data that differ between the study and its request. */
  comparisonResult?: string | null;
}

export interface Series {
  seriesInstanceUID: string;
  orthancSeriesUID: string;
  orthancConfiguration: OrthancConfiguration;
  seriesDescription: string;
  seriesNumber: string;
  seriesDate: string;
  seriesTime: string;
  modality: string;
}

export interface OrthancConfiguration {
  id: number;
  orthancBaseUrl: string;
  orthancProxyUrl?: string;
}

export interface Instance {
  sopInstanceUID: string;
  orthancInstanceUID: string;
  instanceNumber: string;
  imagePositionPatient: string;
  numberOfFrames: string;
  orthancConfiguration: OrthancConfiguration;
}

export interface CreateRequestProcedure {
  orthancConfiguration: OrthancConfiguration;
  patientUuid: string;
  accessionNumber: string;
  requestingPhysician: string;
  requestDescription: string;
  priority: string;
}

export interface RequestProcedure {
  id: number;
  status: string;
  orthancConfiguration: OrthancConfiguration;
  mrsPatientUuid: string;
  accessionNumber: string;
  studyInstanceUID?: string;
  requestingPhysician: string;
  requestDescription: string;
  priority: string;
}

export interface CreateRequestProcedureStep {
  requestId: number;
  modality: string;
  aetTitle: string;
  scheduledPerformingPhysician: string;
  requestedProcedureDescription: string;
  stepStartDate: string;
  stepStartTime: string;
  stationName?: string;
  procedureStepLocation?: string;
}

export interface RequestProcedureStep {
  id: number;
  requestProcedureId: number;
  modality: string;
  aetTitle: string;
  scheduledPerformingPhysician: string;
  requestedProcedureDescription: string;
  stepStartDate: string;
  stepStartTime: string;
  performedProcedureStepStatus: string;
  stationName?: string;
  procedureStepLocation?: string;
}

/** DICOM modalities that can be scheduled on a device, from the most to the least common ones in a general hospital. */
export const acquisitionModalities = [
  'DX',
  'CR',
  'US',
  'CT',
  'MR',
  'MG',
  'RF',
  'XA',
  'BMD',
  'PX',
  'IO',
  'NM',
  'PT',
  'OP',
  'XC',
];

export interface StudiesWithScores {
  studies: Array<DicomStudy>;
  scores: Map<string, number> | Record<string, number>;
}

/** DICOM Requested Procedure Priority (0040,1003) values offered for a new request. */
export const requestPriorities = ['routine', 'high', 'stat'];
