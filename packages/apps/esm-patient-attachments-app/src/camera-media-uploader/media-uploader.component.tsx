import { FileUploaderDropContainer, InlineLoading, InlineNotification } from '@carbon/react';
import { type UploadedFile } from '@openmrs/esm-framework';
import { type DragEvent, useCallback, useContext } from 'react';
import { useTranslation } from 'react-i18next';
import { moduleName } from '../constants';
import CameraMediaUploaderContext from './camera-media-uploader-context.resources';
import styles from './media-uploader.scss';
import { canSavePhotos } from './prepare-photo';
import { useFileSelection } from './useFileSelection';

const MediaUploaderComponent = () => {
  const { t } = useTranslation(moduleName);
  const { allowedExtensions = [], multipleFiles, setFilesToUpload } = useContext(CameraMediaUploaderContext);
  // The whole selection is published together: the review opens with the first file.
  const reviewFiles = useCallback(
    (files: Array<UploadedFile>) => setFilesToUpload?.((previousFiles) => [...previousFiles, ...files]),
    [setFilesToUpload],
  );
  const { dismissMessage, isReading, maxFileSize, message, selectFiles } = useFileSelection(reviewFiles);

  return (
    <div className={styles.uploader}>
      {message && (
        <InlineNotification
          kind="error"
          lowContrast
          onClose={dismissMessage}
          subtitle={message.subtitle}
          title={message.title}
        />
      )}
      <div className={styles.rules}>
        <p>
          {t('supportedFiletypes', 'Permitted files: {{supportedFiles}}, up to {{fileSize}} MB each.', {
            fileSize: maxFileSize,
            supportedFiles: allowedExtensions.join(', '),
          })}
        </p>
        {canSavePhotos(allowedExtensions) && (
          <p>{t('largePhotosAreReduced', 'Large photos are reduced automatically.')}</p>
        )}
        {multipleFiles && (
          <p>
            {t('attachmentBatchInstructions', 'You can select several files and review each one before sending them.')}
          </p>
        )}
      </div>
      {isReading && <InlineLoading description={t('attachmentReadingFiles', 'Preparing selected files')} />}
      <FileUploaderDropContainer
        accept={allowedExtensions.map((extension) => `.${extension}`)}
        className={styles.dropContainer}
        disabled={isReading}
        labelText={t('fileSizeInstructions', 'Choose files or drag them here')}
        multiple={multipleFiles}
        onAddFiles={(event, { addedFiles }) => {
          // Carbon can truncate single-file drops or omit extensionless files before this callback.
          const selectedFiles =
            event.target instanceof HTMLInputElement
              ? event.target.files
              : (event as DragEvent<HTMLElement>).dataTransfer?.files;
          selectFiles(selectedFiles?.length ? Array.from(selectedFiles) : addedFiles);
        }}
      />
    </div>
  );
};

export default MediaUploaderComponent;
