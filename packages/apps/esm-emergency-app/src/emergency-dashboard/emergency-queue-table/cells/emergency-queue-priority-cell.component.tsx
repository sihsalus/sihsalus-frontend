import React from 'react';
import { PriorityTag } from '../../../components/priority-tag.component';
import { usePriorityDisplay } from '../../../hooks/usePriorityDisplay';
import { type EmergencyQueueTableCellProps } from './emergency-queue-name-cell.component';

export const EmergencyQueuePriorityCell: React.FC<EmergencyQueueTableCellProps> = ({ queueEntry }) => {
  const getPriorityDisplay = usePriorityDisplay();

  return <PriorityTag {...getPriorityDisplay(queueEntry)} />;
};
