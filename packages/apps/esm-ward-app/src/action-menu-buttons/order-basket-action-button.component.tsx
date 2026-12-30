import { ActionMenuButton2, ShoppingCartIcon, usePatient } from '@openmrs/esm-framework';
import { useTranslation } from 'react-i18next';
import { useCanEditWards } from '../hooks/useCanEditWards';
import { type WardPatientWorkspaceDefinition } from '../types';

/**
 * This order basket icon appears on the workspace action menu when a Ward Patient Card is clicked
 */
function WardPatientOrderBasketActionButton({ groupProps: { wardPatient } }: WardPatientWorkspaceDefinition) {
  const { t } = useTranslation();
  const canEdit = useCanEditWards();
  const { patient: fhirPatient } = usePatient(wardPatient.patient.uuid);

  if (!canEdit) {
    return null;
  }

  return (
    <ActionMenuButton2
      icon={(props) => <ShoppingCartIcon {...props} />}
      label={t('orderBasket', 'Order basket')}
      workspaceToLaunch={{
        workspaceName: 'ward-patient-order-basket-workspace',
        windowProps: {
          patientUuid: wardPatient.patient.uuid,
          patient: fhirPatient,
          visitContext: wardPatient.visit,
          drugOrderWorkspaceName: 'ward-patient-order-basket-add-drug-order-workspace',
          labOrderWorkspaceName: 'ward-patient-order-basket-add-lab-order-workspace',
          generalOrderWorkspaceName: 'ward-patient-order-basket-add-general-order-workspace',
        },
      }}
      onBeforeWorkspaceLaunch={async () => Boolean(fhirPatient)}
    />
  );
}

export default WardPatientOrderBasketActionButton;
