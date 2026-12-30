import { Button } from '@carbon/react';
import { Camera, TrashCan, Upload } from '@carbon/react/icons';
import { showModal, toOmrsIsoString, type UploadedFile, useLayoutType } from '@openmrs/esm-framework';
import React, { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { moduleName } from '../constants';
import { type CameraMediaUploadView } from './camera-media-uploader-types';
import styles from './capture-photo.scss';

export interface CapturePhotoProps {
  onCapturePhoto(dataUri: string, photoDateTime: string): void;
  onClearPhoto?(): void;
  initialState?: string;
}

const CapturePhoto: React.FC<CapturePhotoProps> = ({ initialState, onCapturePhoto, onClearPhoto }) => {
  const { t } = useTranslation(moduleName);
  const responsiveSize = useLayoutType() === 'tablet' ? 'lg' : 'sm';
  const [dataUri, setDataUri] = useState<string | null>(null);
  const photo = dataUri ?? initialState;

  const openPhotoModal = useCallback(
    (initialView: CameraMediaUploadView) => {
      const close = showModal('capture-photo-modal', {
        allowedExtensions: ['jpg', 'jpeg', 'png'],
        closeModal: () => close(),
        // The photo is stored with the patient, so it has no name of its own.
        collectName: false,
        initialView,
        onFilesReady: ([file]: Array<UploadedFile>) => {
          setDataUri(file.base64Content);
          onCapturePhoto(file.base64Content, toOmrsIsoString(new Date()));
        },
        title: initialView === 'camera' ? t('takePhoto', 'Take photo') : t('addAnImage', 'Add image'),
      });
    },
    [onCapturePhoto, t],
  );

  const handleClearPhoto = useCallback(() => {
    setDataUri(null);
    onClearPhoto?.();
  }, [onClearPhoto]);

  return (
    <>
      <div className={styles.imageContainer}>
        {photo ? (
          <img alt={t('imagePreview', 'Image preview')} className={styles.imagePreview} src={photo} />
        ) : (
          <span className={styles.emptyState}>{t('noImageToDisplay', 'No image to display')}</span>
        )}
      </div>
      <div className={styles.buttonContainer}>
        <Button
          className={styles.actionButton}
          kind="secondary"
          onClick={() => openPhotoModal('camera')}
          renderIcon={Camera}
          size={responsiveSize}
        >
          {t('takePhoto', 'Take photo')}
        </Button>
        <Button
          className={styles.actionButton}
          kind="tertiary"
          onClick={() => openPhotoModal('upload')}
          renderIcon={Upload}
          size={responsiveSize}
        >
          {t('uploadImage', 'Upload image')}
        </Button>
        {dataUri ? (
          <Button
            className={styles.actionButton}
            kind="danger--ghost"
            onClick={handleClearPhoto}
            renderIcon={TrashCan}
            size={responsiveSize}
          >
            {t('clearSelectedImage', 'Clear')}
          </Button>
        ) : null}
      </div>
    </>
  );
};

export default CapturePhoto;
