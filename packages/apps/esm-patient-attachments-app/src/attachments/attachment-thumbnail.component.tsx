import { DocumentPdf, DocumentUnknown } from '@carbon/react/icons';
import { type Attachment } from '@openmrs/esm-framework';
import { useState } from 'react';
import styles from './attachment-thumbnail.scss';

/** View of the attachments module: the small copy it keeps, or the image itself when it is already small. */
const thumbnailView = 'complexdata.view.thumbnail';

interface AttachmentThumbnailProps {
  attachment: Attachment;
  onOpen: () => void;
}

export default function AttachmentThumbnail({ attachment, onOpen }: AttachmentThumbnailProps) {
  const [hasFailed, setHasFailed] = useState(false);
  const isImage = attachment.bytesContentFamily === 'IMAGE' && !hasFailed;

  return (
    <button aria-label={attachment.filename} className={styles.thumbnail} onClick={onOpen} type="button">
      {isImage ? (
        <img
          alt=""
          decoding="async"
          loading="lazy"
          onError={() => setHasFailed(true)}
          src={`${attachment.src}?view=${thumbnailView}`}
        />
      ) : attachment.bytesContentFamily === 'PDF' ? (
        <DocumentPdf size={32} />
      ) : (
        <DocumentUnknown size={32} />
      )}
    </button>
  );
}
