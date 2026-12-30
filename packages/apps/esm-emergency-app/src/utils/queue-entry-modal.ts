import { showModal } from '@openmrs/esm-framework';
import type { EmergencyQueueEntry } from '../resources/emergency.resource';

/** Opens one of the dialogs that act on a patient of the queue. */
export function showQueueEntryModal(name: string, queueEntry: EmergencyQueueEntry) {
  const closeModal = showModal(name, { closeModal: () => closeModal(), queueEntry });
}
