import { useTranslation } from 'react-i18next';
import type { Config } from '../../config-schema';
import { type EmergencyQueueEntry } from '../../resources/emergency.resource';
import { getVisitReason } from '../../utils/priority-comment';
import { EmergencyQueueActionsCell } from './cells/emergency-queue-actions-cell.component';
import { EmergencyQueueNameCell } from './cells/emergency-queue-name-cell.component';
import { EmergencyQueuePriorityCell } from './cells/emergency-queue-priority-cell.component';
import { EmergencyQueueProviderCell } from './cells/emergency-queue-provider-cell.component';
import { EmergencyQueueResponsibleCell } from './cells/emergency-queue-responsible-cell.component';
import { EmergencyQueueStatusCell } from './cells/emergency-queue-status-cell.component';
import { EmergencyQueueVisitReasonCell } from './cells/emergency-queue-visit-reason-cell.component';
import { EmergencyQueueWaitTimeCell } from './cells/emergency-queue-wait-time-cell.component';
import {
  getQueueEntryCommunicationProblem,
  getQueueEntryDocument,
  getQueueEntryIdentificationStatus,
  getQueueEntryMedicalRecordNumber,
  getQueueEntryResponsibleName,
} from './emergency-queue-identity.utils';

export interface EmergencyQueueTableColumn {
  key: string;
  header: string;
  CellComponent: React.FC<{ queueEntry: EmergencyQueueEntry }>;
  getFilterableValue?: (queueEntry: EmergencyQueueEntry) => string | null;
}

export function useEmergencyQueueColumns(
  patientRegistration?: Config['patientRegistration'],
): EmergencyQueueTableColumn[] {
  const { t } = useTranslation();

  return [
    {
      key: 'patient',
      header: t('patient', 'Patient'),
      CellComponent: EmergencyQueueNameCell,
      getFilterableValue: (queueEntry) =>
        [
          queueEntry.patient.person?.display || queueEntry.patient.display,
          getQueueEntryMedicalRecordNumber(queueEntry),
          getQueueEntryDocument(queueEntry)?.identifier,
          getQueueEntryIdentificationStatus(queueEntry, patientRegistration),
          getQueueEntryCommunicationProblem(queueEntry),
        ]
          .filter(Boolean)
          .join(' '),
    },
    {
      key: 'priority',
      header: t('priority', 'Priority'),
      CellComponent: EmergencyQueuePriorityCell,
      getFilterableValue: (queueEntry) => queueEntry.priority?.display || null,
    },
    {
      key: 'waitTime',
      header: t('timeInEmergency', 'Tiempo en emergencia'),
      CellComponent: EmergencyQueueWaitTimeCell,
    },
    {
      key: 'status',
      header: t('status', 'Status'),
      CellComponent: EmergencyQueueStatusCell,
      getFilterableValue: (queueEntry) => queueEntry.status?.display || null,
    },
    {
      key: 'visitReason',
      header: t('visitReason', 'Motivo de consulta'),
      CellComponent: EmergencyQueueVisitReasonCell,
      getFilterableValue: (queueEntry) => getVisitReason(queueEntry.priorityComment),
    },
    {
      key: 'responsible',
      header: t('responsiblePerson', 'Responsable'),
      CellComponent: EmergencyQueueResponsibleCell,
      getFilterableValue: (queueEntry) => getQueueEntryResponsibleName(queueEntry),
    },
    {
      key: 'provider',
      header: t('provider', 'Prestador'),
      CellComponent: EmergencyQueueProviderCell,
      getFilterableValue: (queueEntry) => queueEntry.providerWaitingFor?.display || null,
    },
    {
      key: 'actions',
      header: t('actions', 'Actions'),
      CellComponent: EmergencyQueueActionsCell,
    },
  ];
}
