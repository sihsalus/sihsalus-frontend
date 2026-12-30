import {
  Button,
  ButtonSet,
  FileUploaderItem,
  InlineNotification,
  ModalBody,
  ModalFooter,
  ModalHeader,
} from '@carbon/react';
import { Renew } from '@carbon/react/icons';
import { getAttachmentErrorStatus, showSnackbar, type UploadedFile } from '@openmrs/esm-framework';
import React, { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { moduleName } from '../constants';
import CameraMediaUploaderContext from './camera-media-uploader-context.resources';
import styles from './upload-status.scss';

interface UploadStatusComponentProps {
  title?: string;
}

/** The gateway sends these while the server behind it may still save the file. */
const unconfirmedStatuses = [408, 502, 504];
/** Sending the same file again would be rejected again. */
const permanentStatuses = [400, 403, 413, 415];

interface UploadItem {
  id: number;
  file: UploadedFile;
  status: 'uploading' | 'complete' | 'failed';
  /** HTTP status of the answer. Without it nobody knows whether the file was saved, so it is not sent again. */
  errorStatus?: number;
}

const UploadStatusComponent: React.FC<UploadStatusComponentProps> = ({ title }) => {
  const { t } = useTranslation(moduleName);
  const { filesToUpload, saveFile, closeModal, clearData, onCompletion } = useContext(CameraMediaUploaderContext);
  const [items, setItems] = useState<Array<UploadItem>>(() =>
    (filesToUpload ?? []).map((file, id) => ({ id, file, status: 'uploading' })),
  );
  const uploadStarted = useRef(false);
  const isUploading = items.some(({ status }) => status === 'uploading');
  const hasUnknownResult = items.some(({ status, errorStatus }) => status === 'failed' && errorStatus === undefined);

  const uploadItems = useCallback(
    async (pendingItems: Array<UploadItem>) => {
      const results = await Promise.all(
        pendingItems.map(async ({ file, id }) => {
          const finish = (result: Pick<UploadItem, 'status' | 'errorStatus'>) =>
            setItems((previous) => previous.map((item) => (item.id === id ? { ...item, ...result } : item)));

          try {
            await saveFile(file);
            finish({ status: 'complete', errorStatus: undefined });
            return true;
          } catch (error) {
            const errorStatus = getAttachmentErrorStatus(error);
            finish({
              status: 'failed',
              errorStatus: unconfirmedStatuses.includes(errorStatus) ? undefined : errorStatus,
            });
            return false;
          }
        }),
      );

      const savedCount = results.filter(Boolean).length;
      const failedCount = results.length - savedCount;
      // The window may be closed by now, so the result is also announced outside it.
      if (failedCount > 0) {
        showSnackbar({
          kind: 'error',
          subtitle: t(
            'filesNotUploaded',
            '{{count}} files were not uploaded. Check the list of attachments before trying again.',
            { count: failedCount },
          ),
          title: t('uploadError', 'Error uploading file'),
        });
      } else {
        showSnackbar({
          isLowContrast: true,
          kind: 'success',
          subtitle: t('filesUploaded', '{{count}} files saved', { count: savedCount }),
          title: t('uploadComplete', 'Upload complete'),
        });
      }
      if (savedCount > 0) {
        onCompletion?.();
      }
    },
    [onCompletion, saveFile, t],
  );

  useEffect(() => {
    // This component represents one confirmed batch. Effect replay or new callback identities must not repeat POSTs.
    if (uploadStarted.current || items.length === 0) {
      return;
    }
    uploadStarted.current = true;
    uploadItems(items);
  }, [items, uploadItems]);

  const retry = (item: UploadItem) => {
    const pendingItem: UploadItem = { ...item, status: 'uploading', errorStatus: undefined };
    setItems((previous) => previous.map((previousItem) => (previousItem.id === item.id ? pendingItem : previousItem)));
    uploadItems([pendingItem]);
  };

  const getFailureText = (errorStatus?: number) => {
    switch (errorStatus) {
      case undefined:
        return t(
          'attachmentUploadFailed',
          'Upload could not be confirmed. Close this window and check the list of attachments before trying again.',
        );
      case 400:
      case 415:
        return t('uploadRejected', 'The server rejected this file. Check that it is a valid image or PDF.');
      case 403:
        return t('uploadNotAllowed', 'Your user does not have permission to save attachments.');
      case 413:
        return t('uploadTooLarge', 'The server rejected this file because it is too large.');
      default:
        return t('uploadServerError', 'The server could not save this file. Try again.');
    }
  };

  return (
    <div className={styles.uploadStatus}>
      <ModalHeader
        className={styles.modalHeader}
        closeModal={closeModal}
        title={title || t('addAttachment_title', 'Add Attachment')}
      />
      <ModalBody>
        {isUploading && (
          <p className={styles.hint}>
            {t('uploadWillContinueInTheBackground', 'You can close this window: the upload continues.')}
          </p>
        )}
        <ul className={styles.files}>
          {items.map((item) => (
            <li key={item.id}>
              {item.status === 'failed' ? (
                <>
                  <InlineNotification
                    hideCloseButton
                    kind="error"
                    lowContrast
                    role="alert"
                    subtitle={getFailureText(item.errorStatus)}
                    title={item.file.fileName}
                  />
                  {item.errorStatus !== undefined && !permanentStatuses.includes(item.errorStatus) && (
                    <Button
                      aria-label={`${t('tryAgain', 'Try again')}: ${item.file.fileName}`}
                      kind="ghost"
                      onClick={() => retry(item)}
                      renderIcon={Renew}
                    >
                      {t('tryAgain', 'Try again')}
                    </Button>
                  )}
                </>
              ) : (
                <FileUploaderItem
                  iconDescription={
                    item.status === 'uploading' ? t('uploading', 'Uploading') : t('uploadComplete', 'Upload complete')
                  }
                  name={item.file.fileName}
                  size="lg"
                  status={item.status}
                />
              )}
            </li>
          ))}
        </ul>
      </ModalBody>
      <ModalFooter>
        <ButtonSet className={styles.buttonSet}>
          <Button size="lg" kind="secondary" onClick={clearData} disabled={isUploading || hasUnknownResult}>
            {t('addMoreAttachments', 'Add more attachments')}
          </Button>
          <Button size="lg" kind="primary" onClick={closeModal}>
            {t('closeModal', 'Close')}
          </Button>
        </ButtonSet>
      </ModalFooter>
    </div>
  );
};

export default UploadStatusComponent;
