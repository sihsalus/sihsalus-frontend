import { fireEvent, screen } from '@testing-library/react';
import type {
  DicomStudy,
  Instance,
  OrthancConfiguration,
  RequestProcedure,
  RequestProcedureStep,
  Series,
} from '../src/types';

export const mockPatientUuid = 'synthetic-patient';
/** The SIHSALUS viewer of this origin reads `mockServer`. */
export const mockOrigin = 'https://synthetic.example';

export const mockServer: OrthancConfiguration = {
  id: 1,
  orthancBaseUrl: 'http://orthanc:8042',
  orthancProxyUrl: `${mockOrigin}/orthanc`,
};

export const mockStudy: DicomStudy = {
  id: 1,
  studyInstanceUID: '1.2.3',
  orthancStudyUID: 'orthanc-study',
  orthancConfiguration: mockServer,
  patientName: 'SYNTHETIC^PATIENT',
  mrsPatientUuid: mockPatientUuid,
  studyDate: '20250829',
  studyDescription: 'Chest X-ray',
  linkStatus: 0,
  comparisonResult: null,
};

export const mockSeries: Series = {
  seriesInstanceUID: '1.2.3.4',
  orthancSeriesUID: 'orthanc-series',
  orthancConfiguration: mockServer,
  seriesDescription: 'Frontal view',
  seriesNumber: '1',
  seriesDate: '20250829',
  seriesTime: '101500',
  modality: 'DX',
};

export const mockInstance: Instance = {
  sopInstanceUID: '1.2.3.4.5',
  orthancInstanceUID: 'orthanc-instance',
  instanceNumber: '1',
  imagePositionPatient: '0\\0\\0',
  numberOfFrames: '1',
  orthancConfiguration: mockServer,
};

export const mockRequest: RequestProcedure = {
  id: 1,
  status: 'scheduled',
  orthancConfiguration: mockServer,
  mrsPatientUuid: mockPatientUuid,
  accessionNumber: 'SYNTHETIC-1',
  studyInstanceUID: '2.25.1',
  requestingPhysician: 'Synthetic clinician',
  requestDescription: 'Knee X-ray',
  priority: 'routine',
};

export const mockStep: RequestProcedureStep = {
  id: 7,
  requestProcedureId: 1,
  modality: 'DX',
  aetTitle: 'SYNTHETIC_AE',
  scheduledPerformingPhysician: 'Synthetic radiographer',
  requestedProcedureDescription: 'Knee X-ray, two views',
  stepStartDate: '20250830',
  stepStartTime: '143000',
  performedProcedureStepStatus: 'scheduled',
  stationName: 'Device 1',
  procedureStepLocation: 'Room 2',
};

/** Carbon places the open menu by its size, which is unknown without a layout, so its items are found by text. */
export function openRowMenu(rowName: string | RegExp) {
  const name = typeof rowName === 'string' ? `More options: ${rowName}` : rowName;
  fireEvent.click(screen.getByRole('button', { name }));
}

export function chooseFromRowMenu(rowName: string | RegExp, itemText: string) {
  openRowMenu(rowName);
  fireEvent.click(screen.getByText(itemText));
}
