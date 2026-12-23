import { type UploadedFile, useConfig } from '@openmrs/esm-framework';
import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type AttachmentsConfig } from '../attachments-config-schema';
import { moduleName } from '../constants';
import CameraMediaUploaderContext from './camera-media-uploader-context.resources';
import { getEffectiveMaxFileSizeMb, readSelection, SelectionError, type SelectionProblem } from './select-files';

interface SelectionMessage {
  title: string;
  subtitle: string;
}

/** Reads the files chosen in the picker or taken with the camera, and explains why when they cannot be used. */
export function useFileSelection(onFilesRead: (files: Array<UploadedFile>) => void) {
  const { t } = useTranslation(moduleName);
  const { maxFileSize: configuredMaxFileSize } = useConfig<AttachmentsConfig>();
  const { allowedExtensions = [], maxFileSizeMb, multipleFiles } = useContext(CameraMediaUploaderContext);
  const maxFileSize = getEffectiveMaxFileSizeMb(configuredMaxFileSize, maxFileSizeMb);
  const [problem, setProblem] = useState<SelectionProblem | null>(null);
  const [isReading, setIsReading] = useState(false);
  const readingRef = useRef(false);
  const activeRef = useRef(true);

  useEffect(() => {
    activeRef.current = true;
    return () => {
      activeRef.current = false;
    };
  }, []);

  const selectFiles = useCallback(
    async (files: Array<File>) => {
      if (readingRef.current || files.length === 0) {
        return;
      }

      readingRef.current = true;
      setProblem(null);
      setIsReading(true);
      try {
        const selection = await readSelection(files, { allowedExtensions, maxFileSizeMb: maxFileSize, multipleFiles });
        if (activeRef.current) {
          onFilesRead(selection);
        }
      } catch (error) {
        if (activeRef.current) {
          setProblem(error instanceof SelectionError ? error.problem : { kind: 'unreadable' });
        }
      } finally {
        readingRef.current = false;
        if (activeRef.current) {
          setIsReading(false);
        }
      }
    },
    [allowedExtensions, maxFileSize, multipleFiles, onFilesRead],
  );

  const dismissMessage = useCallback(() => setProblem(null), []);

  const getMessage = (selectionProblem: SelectionProblem): SelectionMessage => {
    switch (selectionProblem.kind) {
      case 'unavailable':
        return {
          title: t('attachmentUploadUnavailableTitle', 'Attachment upload unavailable'),
          subtitle: t(
            'attachmentUploadUnavailable',
            'No permitted attachment types have been configured. Contact the system administrator.',
          ),
        };
      case 'severalFiles':
        return {
          title: t('uploadError', 'Error uploading file'),
          subtitle: t('singleAttachmentOnly', 'Select one file at a time for this attachment.'),
        };
      case 'tooLarge':
        return {
          title: t('fileSizeLimitExceededText', 'File size limit exceeded'),
          subtitle: t('attachmentFileTooLarge', 'The file "{{fileName}}" exceeds the size limit of {{fileSize}} MB.', {
            fileName: selectionProblem.fileName,
            fileSize: maxFileSize,
          }),
        };
      case 'heic':
        return {
          title: t('unsupportedFileType', 'Unsupported file type'),
          subtitle: t(
            'attachmentIsHeic',
            'The photo "{{fileName}}" is in the iPhone HEIC format. Take it again from this window or save it as JPG.',
            { fileName: selectionProblem.fileName },
          ),
        };
      case 'unsupported':
        return {
          title: t('unsupportedFileType', 'Unsupported file type'),
          subtitle: t(
            'chooseAnAllowedFileType',
            'The file "{{fileName}}" cannot be uploaded. Use one of these permitted extensions: {{supportedExtensions}}.',
            { fileName: selectionProblem.fileName, supportedExtensions: allowedExtensions.join(', ') },
          ),
        };
      case 'empty':
        return {
          title: t('attachmentReadFailedTitle', 'Files could not be read'),
          subtitle: t('attachmentIsEmpty', 'The file "{{fileName}}" is empty.', {
            fileName: selectionProblem.fileName,
          }),
        };
      default:
        return {
          title: t('attachmentReadFailedTitle', 'Files could not be read'),
          subtitle: t(
            'attachmentReadFailed',
            'No files were added. Check that the selected files can be opened and select them again.',
          ),
        };
    }
  };

  return {
    dismissMessage,
    isReading,
    maxFileSize,
    message: problem ? getMessage(problem) : null,
    selectFiles,
  };
}
