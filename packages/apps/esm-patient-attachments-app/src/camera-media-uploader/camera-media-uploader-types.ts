import { type FetchResponse, type UploadedFile } from '@openmrs/esm-framework';

export type CameraMediaUploadView = 'camera' | 'upload';

export interface CameraMediaUploaderContextType {
  allowedExtensions?: Array<string>;
  clearData?: () => void;
  closeModal?: () => void;
  collectDescription?: boolean;
  collectName?: boolean;
  filesToUpload?: Array<UploadedFile>;
  maxFileSizeMb?: number;
  multipleFiles?: boolean;
  onCompletion?: () => void;
  saveFile?: (file: UploadedFile) => Promise<FetchResponse<unknown>>;
  setFilesToUpload?: React.Dispatch<React.SetStateAction<UploadedFile[]>>;
}
