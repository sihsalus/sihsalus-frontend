import { InlineNotification, ModalBody, ModalHeader, Tab, TabList, TabPanel, TabPanels, Tabs } from '@carbon/react';
import { type FetchResponse, type UploadedFile } from '@openmrs/esm-framework';
import { parseAllowedFileExtensions, useAllowedFileExtensions } from '@openmrs/esm-patient-common-lib';
import React, { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { moduleName } from '../constants';
import CameraComponent from './camera.component';
import styles from './camera-media-uploader.scss';
import CameraMediaUploaderContext from './camera-media-uploader-context.resources';
import { type CameraMediaUploadView } from './camera-media-uploader-types';
import FileReviewContainer from './file-review.component';
import MediaUploaderComponent from './media-uploader.component';
import { canSavePhotos } from './prepare-photo';
import UploadStatusComponent from './upload-status.component';

interface CameraMediaUploaderModalProps {
  allowedExtensions?: Array<string>;
  closeModal: () => void;
  collectDescription?: boolean;
  /** False when the caller gives the file its own name. */
  collectName?: boolean;
  initialView?: CameraMediaUploadView;
  maxFileSizeMb?: number;
  multipleFiles?: boolean;
  /** Called when the uploads end, if at least one file was saved. */
  onCompletion?: () => void;
  /**
   * For callers that keep the files and send them later with their own form.
   * They get every reviewed file at once and the modal closes without uploading.
   */
  onFilesReady?: (files: Array<UploadedFile>) => void;
  saveFile?: (file: UploadedFile) => Promise<FetchResponse<unknown>>;
  /** Requires an explicit workflow allowlist backed by scoped server validation. */
  skipConfiguredAllowlistLookup?: boolean;
  title?: string;
}

const CameraMediaUploaderModal: React.FC<CameraMediaUploaderModalProps> = ({
  allowedExtensions,
  closeModal,
  collectDescription,
  collectName = true,
  initialView = 'upload',
  maxFileSizeMb,
  multipleFiles,
  onCompletion,
  onFilesReady,
  saveFile,
  skipConfiguredAllowlistLookup,
  title,
}) => {
  const { t } = useTranslation(moduleName);
  const modalTitle = title || t('addAttachment_title', 'Add Attachment');
  const hasExplicitAllowlist = allowedExtensions !== undefined;
  const usesWorkflowAllowlistOnly = Boolean(skipConfiguredAllowlistLookup && hasExplicitAllowlist);
  const {
    allowedFileExtensions,
    error: configurationError,
    isConfigured,
    isLoading,
  } = useAllowedFileExtensions(!usesWorkflowAllowlistOnly);
  const [filesToUpload, setFilesToUpload] = useState<Array<UploadedFile>>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [view, setView] = useState<CameraMediaUploadView>(initialView);
  const effectiveAllowedExtensions = useMemo(() => {
    if (!hasExplicitAllowlist) {
      return allowedFileExtensions;
    }

    const workflowAllowlist = parseAllowedFileExtensions(allowedExtensions?.join(',') ?? '');
    return usesWorkflowAllowlistOnly
      ? workflowAllowlist
      : allowedFileExtensions.filter((extension) => workflowAllowlist.includes(extension));
  }, [allowedExtensions, allowedFileExtensions, hasExplicitAllowlist, usesWorkflowAllowlistOnly]);
  const isAllowlistMissing = !usesWorkflowAllowlistOnly && (Boolean(configurationError) || !isConfigured);
  const isUploadUnavailable = isAllowlistMissing || effectiveAllowedExtensions.length === 0;

  const clearData = useCallback(() => {
    setFilesToUpload([]);
    setIsUploading(false);
  }, []);

  const handleReviewed = useCallback(
    (files: Array<UploadedFile>) => {
      if (onFilesReady) {
        onFilesReady(files);
        closeModal();
      } else {
        setIsUploading(true);
      }
    },
    [closeModal, onFilesReady],
  );

  if (isLoading || isUploadUnavailable) {
    return (
      <div className={styles.modal}>
        <ModalHeader closeModal={closeModal} title={modalTitle} />
        <ModalBody>
          {isLoading ? (
            <InlineNotification
              hideCloseButton
              kind="info"
              subtitle={t('attachmentConfigurationLoading', 'Loading the permitted attachment types.')}
              title={t('attachmentConfigurationLoadingTitle', 'Checking attachment configuration')}
            />
          ) : (
            <InlineNotification
              hideCloseButton
              kind="error"
              subtitle={t(
                'attachmentUploadUnavailable',
                'No permitted attachment types have been configured. Contact the system administrator.',
              )}
              title={t('attachmentUploadUnavailableTitle', 'Attachment upload unavailable')}
            />
          )}
        </ModalBody>
      </div>
    );
  }

  const renderStep = () => {
    if (isUploading) {
      return <UploadStatusComponent title={title} />;
    }
    if (filesToUpload.length > 0) {
      return <FileReviewContainer isUpload={!onFilesReady} onCompletion={handleReviewed} title={title} />;
    }
    return (
      <div className={styles.modal}>
        <ModalHeader closeModal={closeModal} title={modalTitle} />
        <ModalBody>
          {canSavePhotos(effectiveAllowedExtensions) ? (
            <Tabs
              onChange={({ selectedIndex }) => setView(selectedIndex === 0 ? 'camera' : 'upload')}
              selectedIndex={view === 'camera' ? 0 : 1}
            >
              <TabList aria-label={modalTitle}>
                <Tab>{t('webcam', 'Camera')}</Tab>
                <Tab>{t('uploadFiles', 'Upload files')}</Tab>
              </TabList>
              <TabPanels>
                <TabPanel>{view === 'camera' && <CameraComponent />}</TabPanel>
                <TabPanel>
                  <MediaUploaderComponent />
                </TabPanel>
              </TabPanels>
            </Tabs>
          ) : (
            <MediaUploaderComponent />
          )}
        </ModalBody>
      </div>
    );
  };

  return (
    <CameraMediaUploaderContext.Provider
      value={{
        allowedExtensions: effectiveAllowedExtensions,
        clearData,
        closeModal,
        collectDescription,
        collectName,
        filesToUpload,
        maxFileSizeMb,
        multipleFiles,
        onCompletion,
        saveFile,
        setFilesToUpload,
      }}
    >
      {renderStep()}
    </CameraMediaUploaderContext.Provider>
  );
};

export default CameraMediaUploaderModal;
