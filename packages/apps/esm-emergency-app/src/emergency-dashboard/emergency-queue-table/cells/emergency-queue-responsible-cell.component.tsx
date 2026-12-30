import React from 'react';
import { getQueueEntryResponsibleName } from '../emergency-queue-identity.utils';
import { type EmergencyQueueTableCellProps } from './emergency-queue-name-cell.component';

export const EmergencyQueueResponsibleCell: React.FC<EmergencyQueueTableCellProps> = ({ queueEntry }) => (
  <span>{getQueueEntryResponsibleName(queueEntry) || '-'}</span>
);
