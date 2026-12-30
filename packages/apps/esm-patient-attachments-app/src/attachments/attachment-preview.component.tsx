import { Button } from '@carbon/react';
import { DocumentPdf } from '@carbon/react/icons';
import { CloseIcon, getCoreTranslation, TrashCanIcon, useLayoutType } from '@openmrs/esm-framework';
import Linkify from 'linkify-react';
import React, { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { moduleName } from '../constants';
import { type AttachmentTableData } from '../utils';
import styles from './attachment-preview.scss';

interface AttachmentPreviewProps {
  attachmentToPreview: AttachmentTableData;
  onClosePreview: () => void;
  /** Left out for people who can only read attachments. */
  onDeleteAttachment?: (attachment: AttachmentTableData) => void;
}

const AttachmentPreview: React.FC<AttachmentPreviewProps> = ({
  attachmentToPreview,
  onClosePreview,
  onDeleteAttachment,
}) => {
  const { t } = useTranslation(moduleName);
  const responsiveSize = useLayoutType() === 'tablet' ? 'lg' : 'md';
  const dialogRef = useRef<HTMLDialogElement>(null);
  const isPdf = attachmentToPreview.bytesContentFamily === 'PDF';

  useEffect(() => {
    if (!dialogRef.current?.open) {
      dialogRef.current?.showModal();
    }
  }, []);

  const closePreview = () => dialogRef.current?.close();

  return (
    <dialog
      aria-label={t('attachmentPreview', 'Attachment preview')}
      className={styles.dialog}
      onClose={onClosePreview}
      ref={dialogRef}
    >
      <div className={styles.layout}>
        <div className={styles.preview}>
          <Button
            className={styles.closeButton}
            hasIconOnly
            iconDescription={t('closePreview', 'Close preview')}
            kind="ghost"
            onClick={closePreview}
            renderIcon={CloseIcon}
            size={responsiveSize}
            tooltipPosition="right"
          />
          <div className={styles.content}>
            {isPdf ? (
              // Browsers show nothing for a PDF inside a sandboxed frame, and an uploaded
              // file must not run inside the clinical page. It opens in its own tab.
              <DocumentPdf className={styles.pdfIcon} size={32} />
            ) : (
              <img alt={attachmentToPreview.filename} src={attachmentToPreview.src} />
            )}
          </div>
        </div>
        <div className={styles.details}>
          <h4 className={styles.title}>{attachmentToPreview.filename}</h4>
          <p>{attachmentToPreview.dateTime}</p>
          {attachmentToPreview.description ? (
            <p>
              <Linkify options={{ rel: 'noopener noreferrer', target: '_blank' }}>
                {attachmentToPreview.description}
              </Linkify>
            </p>
          ) : null}
          <a href={attachmentToPreview.src} rel="noopener noreferrer" target="_blank">
            {isPdf ? t('openPdf', 'Open the PDF in another tab') : t('openFullSize', 'Open full size in another tab')}
          </a>
          <a download={attachmentToPreview.originalFilename} href={attachmentToPreview.src}>
            {t('download', 'Download')}
          </a>
          {onDeleteAttachment ? (
            <Button
              kind="danger"
              onClick={() => {
                // The confirmation opens outside this dialog and would stay hidden behind it.
                closePreview();
                onDeleteAttachment(attachmentToPreview);
              }}
              renderIcon={TrashCanIcon}
              size={responsiveSize}
            >
              {getCoreTranslation('delete')}
            </Button>
          ) : null}
        </div>
      </div>
    </dialog>
  );
};

export default AttachmentPreview;
