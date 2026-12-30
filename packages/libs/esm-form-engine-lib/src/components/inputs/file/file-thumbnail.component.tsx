import { CloseFilled, DocumentPdf, DocumentUnknown } from '@carbon/react/icons';
import React from 'react';
import { useTranslation } from 'react-i18next';
import styles from './file-thumbnail.scss';

interface FileThumbnailProps {
  src: string;
  title: string;
  bytesContentFamily: string;
  /** Left out when the form is only being read. */
  removeFileCb?: () => void;
}

export function FileThumbnail({ bytesContentFamily, removeFileCb, src, title }: FileThumbnailProps): React.JSX.Element {
  const { t } = useTranslation();

  return (
    <div className={styles.thumbnail}>
      {bytesContentFamily === 'image' ? (
        <img className={styles.imageThumbnail} src={src} alt={title} />
      ) : (
        <div className={styles.document}>
          {bytesContentFamily === 'pdf' ? <DocumentPdf size={24} /> : <DocumentUnknown size={24} />}
          <span className={styles.name}>{title}</span>
        </div>
      )}
      {removeFileCb ? (
        <button
          aria-label={t('removeFile', 'Remove file: {{name}}', { name: title })}
          className={styles.removeButton}
          onClick={removeFileCb}
          type="button"
        >
          <CloseFilled size={20} />
        </button>
      ) : null}
    </div>
  );
}
