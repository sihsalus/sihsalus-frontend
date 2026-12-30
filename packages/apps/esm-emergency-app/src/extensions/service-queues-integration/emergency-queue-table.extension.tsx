/**
 * Shows the list of emergency patients inside Colas de servicio, when the user has chosen the emergency
 * location. It takes the place of the list of Colas de servicio, which hides its own.
 */
import EmergencyQueueTable from '../../emergency-dashboard/emergency-queue-table/emergency-queue-table.component';
import { useIsEmergencyLocation } from '../../utils/emergency-detection';
import { useEmergencyUiActiveClaim, useServiceQueuesFilters } from '../../utils/service-queues-integration';
import styles from './service-queues-integration.scss';

export default function EmergencyQueueTableExtension() {
  const isEmergencyLocation = useIsEmergencyLocation();
  const filters = useServiceQueuesFilters();
  useEmergencyUiActiveClaim(isEmergencyLocation);

  return isEmergencyLocation ? (
    <div className={styles.piece}>
      <EmergencyQueueTable filters={filters} />
    </div>
  ) : null;
}
