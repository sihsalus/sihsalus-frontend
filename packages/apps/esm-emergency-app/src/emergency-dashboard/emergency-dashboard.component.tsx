import React from 'react';
import ErrorBoundary from '../error-boundary.component';
import EmergencyAlerts from './emergency-alerts/emergency-alerts.component';
import styles from './emergency-dashboard.scss';
import EmergencyHeader from './emergency-header/emergency-header.component';
import EmergencyQueueTable from './emergency-queue-table/emergency-queue-table.component';
import EmergencySummary from './emergency-summary/emergency-summary.component';

/**
 * The emergency service in one page: who is waiting too long, how many patients there are in each
 * priority and the list of all of them. Whoever shows it has to provide the place for its forms.
 */
const EmergencyDashboard: React.FC = () => (
  <ErrorBoundary>
    <div className={styles.page}>
      <EmergencyHeader />
      <div className={styles.content}>
        <EmergencyAlerts />
        <EmergencySummary />
        <EmergencyQueueTable />
      </div>
    </div>
  </ErrorBoundary>
);

export default EmergencyDashboard;
