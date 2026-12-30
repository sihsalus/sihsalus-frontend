import React from 'react';

import OdontogramDashboard from '../odontogram-dashboard/odontogram-dashboard.component';
import styles from './odontologia-dashboard.scss';

type OdontologiaDashboardProps = {
  patientUuid: string;
};

const OdontologiaDashboard: React.FC<OdontologiaDashboardProps> = ({ patientUuid }) => (
  <div className={styles.page}>
    <section className={styles.section} aria-labelledby="odontologia-odontogram-section-title">
      {/* The chart can change the patient without a new mount: an open record must not pass to the next one. */}
      <OdontogramDashboard key={patientUuid} patientUuid={patientUuid} />
    </section>
  </div>
);

export default OdontologiaDashboard;
