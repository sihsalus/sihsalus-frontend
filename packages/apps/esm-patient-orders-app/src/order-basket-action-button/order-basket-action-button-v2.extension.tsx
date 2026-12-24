import { ActionMenuButton2, ShoppingCartIcon, UserHasAccess } from '@openmrs/esm-framework';
import { orderBasketPrivileges } from '../order-basket-access';
import {
  type PatientChartWorkspaceActionButtonProps,
  useOrderBasket,
  usePatientChartStore,
  useStartVisitIfNeeded,
} from '@openmrs/esm-patient-common-lib';
import React, { type ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';

const OrderBasketActionButton: React.FC<PatientChartWorkspaceActionButtonProps> = ({ groupProps }) => {
  const { t } = useTranslation();
  const { orders } = useOrderBasket();
  const patientChartContext = usePatientChartStore();
  const patientUuid = groupProps?.patientUuid ?? patientChartContext.patientUuid;
  const patientChartGroupProps =
    groupProps ??
    (patientUuid
      ? {
          patient: patientChartContext.patient,
          patientUuid,
          visitContext: patientChartContext.visitContext,
          mutateVisitContext: patientChartContext.mutateVisitContext,
        }
      : null);
  const startVisitIfNeeded = useStartVisitIfNeeded(patientUuid ?? undefined);

  return (
    <UserHasAccess privilege={orderBasketPrivileges}>
      <ActionMenuButton2
        icon={(props: ComponentProps<typeof ShoppingCartIcon>) => <ShoppingCartIcon {...props} />}
        label={t('orderBasket', 'Order basket')}
        shortLabel={t('orderBasketShort', 'Basket')}
        tagContent={orders?.length > 0 ? orders.length : undefined}
        workspaceToLaunch={{
          workspaceName: 'order-basket',
          workspaceProps: patientUuid ? { patientUuid } : undefined,
          windowProps: patientUuid ? { patientUuid } : undefined,
          groupProps: patientChartGroupProps ? { ...patientChartGroupProps } : null,
        }}
        onBeforeWorkspaceLaunch={startVisitIfNeeded}
      />
    </UserHasAccess>
  );
};

export default OrderBasketActionButton;
