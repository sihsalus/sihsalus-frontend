import React from 'react';
import { getVisitReason } from '../../../utils/priority-comment';
import { type EmergencyQueueTableCellProps } from './emergency-queue-name-cell.component';
import styles from './emergency-queue-visit-reason-cell.scss';

export const EmergencyQueueVisitReasonCell: React.FC<EmergencyQueueTableCellProps> = ({ queueEntry }) => (
  <p className={styles.visitReason}>{getVisitReason(queueEntry.priorityComment) || '-'}</p>
);
