import { ArrowRight } from '@carbon/react/icons';
import { attach, ConfigurableLink, ExtensionSlot, useConfig, userHasAccess, useSession } from '@openmrs/esm-framework';
import { useTranslation } from 'react-i18next';
import { type WardConfigObject } from '../../config-schema';
import { patientChartPrivilege } from '../../constant';
import { useCanEditWards } from '../../hooks/useCanEditWards';
import { type WardPatientWorkspaceDefinition } from '../../types';
import { WardPanel } from '../ward-panel/ward-panel.component';
import styles from './ward-patient.style.scss';

attach('ward-patient-workspace-header-slot', 'patient-vitals-info');

/** A patient of the ward at a glance: what else can be done for them is in the menu beside it. */
export default function WardPatientWorkspace({
  groupProps: { wardPatient },
  launchChildWorkspace,
}: WardPatientWorkspaceDefinition) {
  const { t } = useTranslation();
  const session = useSession();
  const canEdit = useCanEditWards();
  const { hideWorkspaceVitalsLinks } = useConfig<WardConfigObject>();
  const { inpatientAdmission, patient, visit } = wardPatient;
  const extensionSlotState = {
    // Whoever can only look at the ward would press a button that opens nothing.
    hideLinks: hideWorkspaceVitalsLinks || !canEdit,
    launchCustomVitalsForm: () => {
      void launchChildWorkspace('ward-patient-vitals-workspace', {
        locationUuid: inpatientAdmission?.currentInpatientLocation?.uuid ?? visit?.location?.uuid,
        patient: {
          birthDate: patient.person?.birthdate,
          id: patient.uuid,
        } as fhir.Patient,
        patientUuid: patient.uuid,
        visitContext: visit,
      });
    },
    patient,
    patientUuid: patient.uuid,
    visitContext: visit,
  };

  return (
    <WardPanel title={t('wardPatient', 'Ward patient')} wardPatient={wardPatient}>
      <ExtensionSlot name="ward-patient-workspace-header-slot" state={extensionSlotState} />
      {userHasAccess(patientChartPrivilege, session?.user) ? (
        <ConfigurableLink
          className={styles.chartLink}
          to={`\${openmrsSpaBase}/patient/${encodeURIComponent(patient.uuid)}/chart`}
        >
          {t('openPatientChart', 'Open the patient chart')}
          <ArrowRight aria-hidden="true" size={16} />
        </ConfigurableLink>
      ) : null}
      <ExtensionSlot name="ward-patient-workspace-content-slot" state={extensionSlotState} />
    </WardPanel>
  );
}
