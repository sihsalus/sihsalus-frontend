import { showModal } from '@openmrs/esm-framework';
import { printLabResultsModalName } from '../../constants';
import type { Order } from '../../types';

export function launchPrintLabResults(orders: Array<Order>) {
  const dispose = showModal(printLabResultsModalName, { size: 'lg', closeModal: () => dispose(), orders });
}
