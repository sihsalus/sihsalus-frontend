import React from 'react';
import { PriorityTag } from '../../../components/priority-tag.component';
import { type EmergencyQueueTableCellProps } from './emergency-queue-name-cell.component';

export const EmergencyQueuePriorityCell: React.FC<EmergencyQueueTableCellProps> = ({ queueEntry }) => (
  <PriorityTag fallbackLabel={queueEntry.priority?.display} priorityUuid={queueEntry.priority?.uuid} />
);
