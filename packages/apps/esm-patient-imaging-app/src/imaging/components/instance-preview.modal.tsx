import { Button, InlineLoading, ModalBody, ModalFooter, ModalHeader } from '@carbon/react';
import { showSnackbar } from '@openmrs/esm-framework';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { previewInstance } from '../../api';
import styles from './modal.scss';

interface InstancePreviewModalProps {
  closeInstancePreviewModal: () => void;
  studyId: number;
  orthancInstanceUID: string;
  imageName: string;
}

const InstancePreviewModal: React.FC<InstancePreviewModalProps> = ({
  closeInstancePreviewModal,
  studyId,
  orthancInstanceUID,
  imageName,
}) => {
  const { t } = useTranslation();
  const [isLoading, setIsLoading] = useState(false);
  const [imageData, setImageData] = useState<string | null>(null);

  useEffect(() => {
    // DICOM preview blobs are large: abort the request on unmount and revoke the
    // object URL so each (re-)run doesn't permanently pin a blob in memory.
    const abortController = new AbortController();
    let objectUrl: string | null = null;
    let cancelled = false;

    setIsLoading(true);
    previewInstance(orthancInstanceUID, studyId, abortController)
      .then(async (response) => {
        const blob = await response.blob();
        if (cancelled) {
          return;
        }
        objectUrl = URL.createObjectURL(blob);
        setImageData(objectUrl);
      })
      .catch(() => {
        if (cancelled) {
          return;
        }
        showSnackbar({
          isLowContrast: false,
          kind: 'error',
          title: t('errorPreviewInstance', 'The image could not be shown'),
          subtitle: t(
            'imagingOperationFailed',
            'The operation could not be completed. Refresh and check the result before trying again.',
          ),
        });
        closeInstancePreviewModal();
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
      abortController.abort();
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
      setImageData(null);
    };
  }, [closeInstancePreviewModal, studyId, orthancInstanceUID, t]);

  return (
    <div>
      <ModalHeader closeModal={closeInstancePreviewModal} title={imageName} />
      <ModalBody>
        {isLoading ? (
          <InlineLoading description={t('loadingImage', 'Loading image...')} />
        ) : imageData ? (
          <img alt={imageName} className={styles.preview} src={imageData} />
        ) : (
          t('previewUnavailable', 'Preview unavailable')
        )}
      </ModalBody>
      <ModalFooter>
        <Button kind="secondary" onClick={closeInstancePreviewModal}>
          {t('close', 'Close')}
        </Button>
      </ModalFooter>
    </div>
  );
};

export default InstancePreviewModal;
