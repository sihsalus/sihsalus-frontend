/**
 * Shows the emergency alerts inside Colas de servicio, when the user has chosen the emergency location.
 */
import EmergencyAlerts from '../../emergency-dashboard/emergency-alerts/emergency-alerts.component';
import { useIsEmergencyLocation } from '../../utils/emergency-detection';
import { useServiceQueuesFilters } from '../../utils/service-queues-integration';
import styles from './service-queues-integration.scss';

export default function EmergencyAlertsExtension() {
  const isEmergencyLocation = useIsEmergencyLocation();
  const filters = useServiceQueuesFilters();

  return isEmergencyLocation ? (
    <div className={styles.piece}>
      <EmergencyAlerts filters={filters} />
    </div>
  ) : null;
}
