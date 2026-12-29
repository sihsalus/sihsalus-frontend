import { launchWorkspace2 } from '@openmrs/esm-framework';
import { ListPage, RowNote, useLocalPages } from '@openmrs/esm-patient-common-lib';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { countServicesWithMethod, useBillableServices, usePaymentMethods } from '../billable-service.resource';
import { AddButton, EditableName } from '../edit-access.component';
import { type PaymentMethodFormProps } from './payment-method-form.workspace';

const openPaymentMethodForm = (props: PaymentMethodFormProps) => launchWorkspace2('payment-method-form', props);

const PaymentMethods: React.FC = () => {
  const { t } = useTranslation();
  const { data: methods, error: methodsFailure, isLoading, refresh } = usePaymentMethods();
  const { data: services, error: servicesFailure, refresh: refreshServices } = useBillableServices();
  const pages = useLocalPages(methods, '');

  return (
    <ListPage
      {...pages}
      actions={
        <AddButton onClick={() => openPaymentMethodForm({})}>{t('addPaymentMethod', 'Add payment method')}</AddButton>
      }
      columns={[
        {
          header: t('paymentMethod', 'Payment method'),
          key: 'paymentMethod',
          render: ({ description, name, uuid }) => (
            <>
              <EditableName onClick={() => openPaymentMethodForm({ methodUuid: uuid })}>{name}</EditableName>
              {description ? <RowNote>{description}</RowNote> : null}
            </>
          ),
        },
        {
          header: t('servicesWithPrice', 'Services with a price'),
          key: 'services',
          render: ({ uuid }) => services && countServicesWithMethod(services, uuid),
        },
      ]}
      description={t('paymentMethodsDescription', 'A service can cost something different with each one.')}
      emptyText={t('noPaymentMethods', 'No payment methods have been added yet.')}
      error={methodsFailure ?? servicesFailure}
      isLoading={isLoading}
      onRefresh={() => {
        refresh();
        refreshServices();
      }}
      title={t('paymentMethods', 'Payment methods')}
    />
  );
};

export default PaymentMethods;
