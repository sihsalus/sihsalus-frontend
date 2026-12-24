import { useTranslation } from 'react-i18next';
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
  getQueueEntryMedicalRecordNumber,
  getQueueEntryResponsibleName,
} from './emergency-queue-identity.utils';

export interface EmergencyQueueTableColumn {
  key: string;
  header: string;
  CellComponent: React.FC<{ queueEntry: EmergencyQueueEntry }>;
  /** What the search looks at: only texts that can be read in the column. The rest has its own filter. */
  getSearchableText?: (queueEntry: EmergencyQueueEntry) => string | undefined;
}

export function useEmergencyQueueColumns(): Array<EmergencyQueueTableColumn> {
  const { t } = useTranslation();

  return [
    {
      key: 'patient',
      header: t('patient', 'Patient'),
      CellComponent: EmergencyQueueNameCell,
      getSearchableText: (queueEntry) =>
        [
          queueEntry.patient.person?.display || queueEntry.patient.display,
          getQueueEntryMedicalRecordNumber(queueEntry),
          getQueueEntryDocument(queueEntry)?.identifier,
          getQueueEntryCommunicationProblem(queueEntry),
        ].join(' '),
    },
    {
      key: 'priority',
      header: t('priority', 'Prioridad'),
      CellComponent: EmergencyQueuePriorityCell,
    },
    {
      key: 'waitTime',
      header: t('timeInEmergency', 'Tiempo en emergencia'),
      CellComponent: EmergencyQueueWaitTimeCell,
    },
    {
      key: 'status',
      header: t('status', 'Estado'),
      CellComponent: EmergencyQueueStatusCell,
    },
    {
      key: 'visitReason',
      header: t('visitReason', 'Motivo de consulta'),
      CellComponent: EmergencyQueueVisitReasonCell,
      getSearchableText: (queueEntry) => getVisitReason(queueEntry.priorityComment),
    },
    {
      key: 'responsible',
      header: t('responsiblePerson', 'Responsable'),
      CellComponent: EmergencyQueueResponsibleCell,
      getSearchableText: getQueueEntryResponsibleName,
    },
    {
      key: 'provider',
      header: t('provider', 'Personal de salud'),
      CellComponent: EmergencyQueueProviderCell,
      getSearchableText: (queueEntry) => queueEntry.providerWaitingFor?.display,
    },
    {
      key: 'actions',
      header: t('actions', 'Acciones'),
      CellComponent: EmergencyQueueActionsCell,
    },
  ];
}
