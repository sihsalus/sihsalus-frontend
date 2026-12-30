import { Exit } from '@carbon/react/icons';
import { ActionMenuButton2, useConfig, useSession } from '@openmrs/esm-framework';
import { useTranslation } from 'react-i18next';
import { useCanEditWards } from '../hooks/useCanEditWards';
import { type DischargeWorkspaceSiderailConfig } from './discharge-workspace-siderail-config-schema';

export default function PatientDischargeSideRailIcon() {
  const { t } = useTranslation();
  const { sessionLocation } = useSession();
  const canEdit = useCanEditWards();
  const { allowedSessionLocationUuids } = useConfig<DischargeWorkspaceSiderailConfig>();

  if (
    !canEdit ||
    (allowedSessionLocationUuids.length > 0 && !allowedSessionLocationUuids.includes(sessionLocation?.uuid))
  ) {
    return null;
  }

  return (
    <ActionMenuButton2
      icon={(props) => <Exit {...props} />}
      label={t('discharge', 'Discharge')}
      workspaceToLaunch={{
        workspaceName: 'patient-discharge-workspace',
      }}
    />
  );
}
