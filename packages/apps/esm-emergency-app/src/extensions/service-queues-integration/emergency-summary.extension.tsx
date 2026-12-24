/**
 * Shows how many patients there are in each priority inside Colas de servicio, when the user has chosen
 * the emergency location. It takes the place of the metrics of Colas de servicio, which hides its own.
 */
import EmergencySummary from '../../emergency-dashboard/emergency-summary/emergency-summary.component';
import { useIsEmergencyLocation } from '../../utils/emergency-detection';
import { useEmergencyUiActiveClaim, useServiceQueuesFilters } from '../../utils/service-queues-integration';
import styles from './service-queues-integration.scss';

export default function EmergencySummaryExtension() {
  const isEmergencyLocation = useIsEmergencyLocation();
  const filters = useServiceQueuesFilters();
  useEmergencyUiActiveClaim(isEmergencyLocation);

  return isEmergencyLocation ? (
    <div className={styles.piece}>
      <EmergencySummary filters={filters} />
    </div>
  ) : null;
}
