import { ActionMenuButton2, MovementIcon } from '@openmrs/esm-framework';
import { useTranslation } from 'react-i18next';
import { useCanEditWards } from '../hooks/useCanEditWards';

export default function PatientTransferAndSwapSiderailIcon() {
  const { t } = useTranslation();

  if (!useCanEditWards()) {
    return null;
  }

  return (
    <ActionMenuButton2
      icon={(props) => <MovementIcon {...props} />}
      label={t('transfer', 'Transfer')}
      workspaceToLaunch={{
        workspaceName: 'ward-patient-transfer-swap-workspace',
      }}
    />
  );
}
