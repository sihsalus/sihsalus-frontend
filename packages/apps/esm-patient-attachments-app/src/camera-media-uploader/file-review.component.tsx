import { Button, Form, ModalBody, ModalFooter, ModalHeader, Stack, TextArea, TextInput } from '@carbon/react';
import { Camera, DocumentPdf, DocumentUnknown, TrashCan } from '@carbon/react/icons';
import { zodResolver } from '@hookform/resolvers/zod';
import { getCoreTranslation, type UploadedFile } from '@openmrs/esm-framework';
import React, { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Controller, type SubmitHandler, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { moduleName } from '../constants';
import CameraMediaUploaderContext from './camera-media-uploader-context.resources';
import styles from './file-review.scss';

const maxNameLength = 120;

export interface FileReviewContainerProps {
  /** False when the caller keeps the files and sends them later. */
  isUpload: boolean;
  onCompletion: (files: Array<UploadedFile>) => void;
  title?: string;
}

interface FilePreviewProps {
  isUpload: boolean;
  onCancel: () => void;
  onRemoveFile?: () => void;
  onRetakePhoto?: () => void;
  onSaveFile: (file: UploadedFile) => void;
  title?: string;
  // TODO: Constrain the file type to a more specific type that only allows image and pdf
  uploadedFile: UploadedFile;
}

const FileReviewContainer: React.FC<FileReviewContainerProps> = ({ isUpload, onCompletion, title }) => {
  const { t } = useTranslation(moduleName);
  const { clearData, closeModal, filesToUpload, setFilesToUpload } = useContext(CameraMediaUploaderContext);
  const [currentFileIndex, setCurrentFileIndex] = useState(0);
  const [removedFiles, setRemovedFiles] = useState(0);
  const [isConfirmingDiscard, setIsConfirmingDiscard] = useState(false);
  const focusBeforeDiscard = useRef<HTMLElement | null>(null);
  const currentFile = filesToUpload[currentFileIndex];

  const handleSave = useCallback(
    (reviewedFile: UploadedFile) => {
      const files = filesToUpload.map((file, index) => (index === currentFileIndex ? reviewedFile : file));
      setFilesToUpload(files);
      if (currentFileIndex < files.length - 1) {
        setCurrentFileIndex(currentFileIndex + 1);
      } else {
        onCompletion(files);
      }
    },
    [currentFileIndex, filesToUpload, onCompletion, setFilesToUpload],
  );

  const handleRemoveFile = useCallback(() => {
    const files = filesToUpload.filter((_, index) => index !== currentFileIndex);
    setFilesToUpload(files);
    // After the last file, return to the one before it: sending always needs its own confirmation.
    setCurrentFileIndex(Math.min(currentFileIndex, files.length - 1));
    setRemovedFiles((count) => count + 1);
  }, [currentFileIndex, filesToUpload, setFilesToUpload]);

  const askToDiscard = useCallback(() => {
    focusBeforeDiscard.current = document.activeElement as HTMLElement | null;
    setIsConfirmingDiscard(true);
  }, []);

  useEffect(() => {
    if (!isConfirmingDiscard) {
      focusBeforeDiscard.current?.focus();
      focusBeforeDiscard.current = null;
    }
  }, [isConfirmingDiscard]);

  // The modal closes with the Escape that reaches the window. Here that would lose the file without asking.
  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        if (isConfirmingDiscard) {
          setIsConfirmingDiscard(false);
        } else {
          askToDiscard();
        }
      }
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [askToDiscard, isConfirmingDiscard]);

  return (
    <div className={styles.review}>
      {isConfirmingDiscard && (
        <div>
          <ModalHeader closeModal={closeModal} title={t('unsavedAttachment', 'Unsaved attachment')} />
          <ModalBody>
            <p className={styles.question}>
              {t('unsavedAttachmentMessage', 'You have an unsaved attachment. Are you sure you want to discard it?')}
            </p>
          </ModalBody>
          <ModalFooter>
            <Button autoFocus kind="secondary" onClick={() => setIsConfirmingDiscard(false)}>
              {t('keepAttachment', 'Keep attachment')}
            </Button>
            <Button
              kind="danger"
              onClick={() => {
                closeModal();
                clearData?.();
              }}
            >
              {getCoreTranslation('discard')}
            </Button>
          </ModalFooter>
        </div>
      )}
      {/* It stays mounted behind the question, so "Keep" returns to what was typed. */}
      <div hidden={isConfirmingDiscard}>
        <ModalHeader className={styles.modalHeader} closeModal={askToDiscard}>
          {title || t('addAttachment_title', 'Add Attachment')}{' '}
          {filesToUpload.length > 1 &&
            t('attachmentReviewPosition', '(File {{current}} of {{total}})', {
              current: currentFileIndex + 1,
              total: filesToUpload.length,
            })}
        </ModalHeader>
        <FilePreview
          isUpload={isUpload}
          key={`${currentFileIndex}-${removedFiles}`}
          onCancel={askToDiscard}
          onRemoveFile={filesToUpload.length > 1 ? handleRemoveFile : undefined}
          onRetakePhoto={currentFile.capturedFromWebcam ? clearData : undefined}
          onSaveFile={handleSave}
          title={title}
          uploadedFile={currentFile}
        />
      </div>
    </div>
  );
};

const FilePreview: React.FC<FilePreviewProps> = ({
  isUpload,
  onCancel,
  onRemoveFile,
  onRetakePhoto,
  onSaveFile,
  title,
  uploadedFile,
}) => {
  const { t } = useTranslation(moduleName);
  const { allowedExtensions = [], collectDescription, collectName } = useContext(CameraMediaUploaderContext);
  const isImage = uploadedFile.fileType === 'image';
  const fileNameWithoutExtension = uploadedFile.fileName.trim().replace(/\.[^\\/.]+$/, '');
  const fileExtension = uploadedFile.fileName.match(/\.[0-9a-z]+$/i)?.[0].toLowerCase() ?? '';
  const nameIsRequired = t('nameIsRequired', 'Name is required');

  const schema = z.object({
    fileName: z
      .string({ error: (issue) => (issue.input === undefined ? nameIsRequired : undefined) })
      .trim()
      .min(1, { message: nameIsRequired }),
    fileDescription: z.string().optional(),
  });

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: {
      fileDescription: uploadedFile.fileDescription,
      fileName: fileNameWithoutExtension.slice(0, maxNameLength),
    },
  });

  const onSubmit: SubmitHandler<z.infer<typeof schema>> = ({ fileDescription, fileName }) => {
    const nameWithoutRepeatedExtension =
      allowedExtensions.reduce((name, extension) => {
        const extensionSuffix = `.${extension}`;
        return name.toLowerCase().endsWith(extensionSuffix) ? name.slice(0, -extensionSuffix.length) : name;
      }, fileName) || fileName;

    onSaveFile({
      ...uploadedFile,
      fileName: `${nameWithoutRepeatedExtension}${fileExtension}`,
      fileDescription: fileDescription ?? '',
    });
  };

  const getSubmitText = () => {
    if (isUpload) {
      return title || t('addAttachment', 'Add attachment');
    }
    return isImage ? t('usePhoto', 'Use photo') : t('useFile', 'Use file');
  };

  return (
    <Form onSubmit={handleSubmit(onSubmit)}>
      <ModalBody>
        <div className={styles.file}>
          <div className={styles.preview}>
            {isImage ? (
              <img src={uploadedFile.base64Content} alt={t('imagePreview', 'Image preview')} />
            ) : (
              <div className={styles.filePlaceholder}>
                {uploadedFile.fileType === 'pdf' ? <DocumentPdf size={32} /> : <DocumentUnknown size={32} />}
              </div>
            )}
            {(onRetakePhoto || onRemoveFile) && (
              <div className={styles.previewActions}>
                {onRetakePhoto && (
                  <Button kind="ghost" onClick={onRetakePhoto} renderIcon={Camera} size="md">
                    {t('retakePhoto', 'Take it again')}
                  </Button>
                )}
                {onRemoveFile && (
                  <Button kind="danger--ghost" onClick={onRemoveFile} renderIcon={TrashCan} size="md">
                    {t('removeFile', 'Remove this file')}
                  </Button>
                )}
              </div>
            )}
          </div>
          {(collectName || (isImage && collectDescription)) && (
            <Stack className={styles.details} gap={5}>
              {collectName && (
                <Controller
                  control={control}
                  name="fileName"
                  render={({ field: { onChange, value } }) => (
                    <TextInput
                      autoFocus
                      id="caption"
                      invalid={!!errors.fileName}
                      invalidText={errors.fileName?.message}
                      labelText={isImage ? t('imageName', 'Image name') : t('fileName', 'File name')}
                      maxLength={maxNameLength}
                      onChange={onChange}
                      placeholder={t('enterAttachmentName', 'Enter attachment name')}
                      value={value}
                    />
                  )}
                />
              )}
              {isImage && collectDescription && (
                <Controller
                  control={control}
                  name="fileDescription"
                  render={({ field: { onChange, value } }) => (
                    <TextArea
                      id="description"
                      labelText={t('imageDescription', 'Image description')}
                      onChange={onChange}
                      placeholder={t('enterAttachmentDescription', 'Enter attachment description')}
                      value={value}
                    />
                  )}
                />
              )}
            </Stack>
          )}
        </div>
      </ModalBody>
      <ModalFooter>
        <Button kind="secondary" onClick={onCancel} size="lg">
          {getCoreTranslation('cancel')}
        </Button>
        <Button
          autoFocus={!collectName}
          onClick={(event) => {
            // The second click of a double click would confirm the next file before anyone saw it.
            if (event.detail > 1) {
              event.preventDefault();
            }
          }}
          size="lg"
          type="submit"
        >
          {getSubmitText()}
        </Button>
      </ModalFooter>
    </Form>
  );
};

export default FileReviewContainer;
