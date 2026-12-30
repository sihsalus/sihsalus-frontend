import { ChartLineData, Favorite } from '@carbon/react/icons';
import { usePatient } from '@openmrs/esm-framework';
import type { TabConfig } from '@openmrs/esm-patient-common-lib';

import { TabbedDashboard } from '@openmrs/esm-patient-common-lib';
import React, { useMemo } from 'react';

const translationNamespace = '@sihsalus/esm-salud-materna-app';

// t('familyPlanning', 'Family planning')
// t('familyPlanningTabs', 'Sections of family planning')
// t('counselingAndMethod', 'Counseling and method')
// t('fpFollowUp', 'Follow-up')

export interface FamilyPlanningProps {
  patient?: fhir.Patient | null;
  patientUuid?: string | null;
}

export const FamilyPlanning: React.FC<FamilyPlanningProps> = ({
  patient: patientProp,
  patientUuid: patientUuidProp,
}) => {
  const { patient: hookPatient, patientUuid: hookPatientUuid } = usePatient();
  const patient = patientProp ?? hookPatient;
  const patientUuid = patientUuidProp ?? hookPatientUuid;
  const tabs: TabConfig[] = useMemo(
    () => [
      {
        labelKey: 'counselingAndMethod',
        icon: Favorite,
        slotName: 'family-planning-methods-slot',
      },
      {
        labelKey: 'fpFollowUp',
        icon: ChartLineData,
        slotName: 'family-planning-followup-slot',
      },
    ],
    [],
  );

  if (!patient || !patientUuid) {
    return null;
  }

  return (
    <TabbedDashboard
      patient={patient}
      patientUuid={patientUuid}
      titleKey="familyPlanning"
      tabs={tabs}
      ariaLabelKey="familyPlanningTabs"
      translationNamespace={translationNamespace}
    />
  );
};
