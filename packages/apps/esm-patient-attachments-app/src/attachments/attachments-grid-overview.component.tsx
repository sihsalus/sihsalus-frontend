import React from 'react';
import { type AttachmentTableData } from '../utils';
import AttachmentThumbnail from './attachment-thumbnail.component';
import styles from './attachments-grid-overview.scss';

interface AttachmentsGridOverviewProps {
  attachments: Array<AttachmentTableData>;
  onOpenAttachment: (attachment: AttachmentTableData) => void;
}

const AttachmentsGridOverview: React.FC<AttachmentsGridOverviewProps> = ({ attachments, onOpenAttachment }) => (
  <ul className={styles.gallery}>
    {attachments.map((attachment) => (
      <li key={attachment.id}>
        <AttachmentThumbnail attachment={attachment} onOpen={() => onOpenAttachment(attachment)} />
        <p className={styles.title}>{attachment.filename}</p>
        <p className={styles.date}>{attachment.dateTime}</p>
      </li>
    ))}
  </ul>
);

export default AttachmentsGridOverview;
