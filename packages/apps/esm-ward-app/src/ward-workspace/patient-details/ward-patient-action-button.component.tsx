import { ActionMenuButton2, UserAvatarIcon } from '@openmrs/esm-framework';
import { useTranslation } from 'react-i18next';
import { useSharedPatient } from '../../hooks/useSharedPatient';
import { type WardPatientWorkspaceDefinition } from '../../types';

/** It is there for as long as any panel of the patient is open. */
export default function WardPatientActionButton({ groupProps: { patientUuid } }: WardPatientWorkspaceDefinition) {
  const { t } = useTranslation();
  useSharedPatient(patientUuid);

  return (
    <ActionMenuButton2
      icon={(props) => <UserAvatarIcon {...props} />}
      label={t('patient', 'Patient')}
      workspaceToLaunch={{
        workspaceName: 'ward-patient-workspace',
      }}
    />
  );
}
