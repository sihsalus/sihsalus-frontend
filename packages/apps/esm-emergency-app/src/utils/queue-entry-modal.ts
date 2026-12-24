import { showModal } from '@openmrs/esm-framework';
import { MODALS } from '../constants';
import type { EmergencyQueueEntry } from '../resources/emergency.resource';

/** Opens one of the dialogs that act on a patient of the queue. */
export function showQueueEntryModal(name: string, queueEntry: EmergencyQueueEntry) {
  const closeModal = showModal(name, { closeModal: () => closeModal(), queueEntry });
}

/** Prints the label of a patient. */
export function showIdentityPrintModal(patientUuid: string) {
  const closeModal = showModal(MODALS.PRINT_PATIENT_IDENTITY, {
    closeModal: () => closeModal(),
    context: 'emergency',
    patientUuid,
  });
}

/** Asks before taking patients out of the queue. */
export function showRemovalModal(queueEntries: Array<EmergencyQueueEntry>) {
  const closeModal = showModal(MODALS.REMOVE_QUEUE_ENTRIES, {
    closeModal: () => closeModal(),
    queueEntries,
    size: 'sm',
  });
}
