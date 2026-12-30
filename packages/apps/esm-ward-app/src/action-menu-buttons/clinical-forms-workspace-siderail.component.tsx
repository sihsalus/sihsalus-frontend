import { Document } from '@carbon/react/icons';
import { ActionMenuButton2 } from '@openmrs/esm-framework';
import { useTranslation } from 'react-i18next';

/** The forms are those of the patient's chart, which takes the patient from what every panel of the ward shares. */
export default function ClinicalFormsWorkspaceSideRailIcon() {
  const { t } = useTranslation();

  return (
    <ActionMenuButton2
      icon={(props) => <Document {...props} />}
      label={t('clinicalForms', 'Clinical forms')}
      workspaceToLaunch={{
        windowProps: { formEntryWorkspaceName: 'ward-patient-form-entry-workspace' },
        workspaceName: 'ward-patient-clinical-forms-workspace',
      }}
    />
  );
}
