import { ActionMenuButton2, StickyNoteAddIcon } from '@openmrs/esm-framework';
import { useTranslation } from 'react-i18next';
import { useCanEditWards } from '../../hooks/useCanEditWards';

export default function WardPatientNotesActionButton() {
  const { t } = useTranslation();

  if (!useCanEditWards()) {
    return null;
  }

  return (
    <ActionMenuButton2
      icon={(props) => <StickyNoteAddIcon {...props} size={16} />}
      label={t('PatientNote', 'Patient Note')}
      workspaceToLaunch={{
        workspaceName: 'ward-patient-notes-workspace',
      }}
    />
  );
}
