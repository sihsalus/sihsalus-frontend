import { ExtensionSlot } from '@openmrs/esm-framework';
import React from 'react';

interface VaccinationScheduleProps {
  patientUuid: string;
}

/** The immunizations app owns the schedule, its title and its actions; CRED only gives it a place. */
const VaccinationSchedule: React.FC<VaccinationScheduleProps> = ({ patientUuid }) => (
  <ExtensionSlot
    name="patient-chart-vacunacion-dashboard-slot"
    state={{
      patientUuid,
      basePath: 'Vacunacion',
    }}
  />
);

export default VaccinationSchedule;
