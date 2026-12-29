import { type Workspace2DefinitionProps } from '@openmrs/esm-framework';
import {
  FieldGrid,
  FormLayout,
  FormPanel,
  RemovalSection,
  SaveButtons,
  TextField,
} from '@openmrs/esm-patient-common-lib';
import React, { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import {
  countServicesWithMethod,
  descriptionLength,
  nameLength,
  type PaymentMethod,
  removePaymentMethod,
  savePaymentMethod,
  useBillableServices,
  usePaymentMethods,
} from '../billable-service.resource';
import { useRecordForm } from '../use-record-form';

export interface PaymentMethodFormProps {
  /** The payment method to change. Without it, the form adds a new one. */
  methodUuid?: string;
}

interface PaymentMethodEditorProps extends Pick<Workspace2DefinitionProps, 'closeWorkspace'> {
  method?: PaymentMethod;
  methods: Array<PaymentMethod>;
  onDirtyChange: (isDirty: boolean) => void;
  refresh: () => void;
  serviceCount: number;
}

const PaymentMethodEditor: React.FC<PaymentMethodEditorProps> = ({
  closeWorkspace,
  method,
  methods,
  onDirtyChange,
  refresh,
  serviceCount,
}) => {
  const { t } = useTranslation();
  const { checkName, finish, notice, send } = useRecordForm({
    closeWorkspace,
    records: methods,
    refresh,
    uuid: method?.uuid,
  });
  const {
    control,
    formState: { isDirty, isSubmitting },
    handleSubmit,
  } = useForm({ defaultValues: { description: method?.description ?? '', name: method?.name ?? '' } });

  useEffect(() => onDirtyChange(isDirty), [isDirty, onDirtyChange]);

  const save = ({ description, ...values }: { description: string; name: string }) => {
    const name = values.name.trim();
    return send(savePaymentMethod({ description: description.trim(), name }, method?.uuid), name, {
      accepted: t('paymentMethodSaved', 'Payment method saved'),
      refused: t('paymentMethodNotSaved', 'The payment method could not be saved'),
    });
  };

  const removeThisMethod = async () => {
    await removePaymentMethod(method.uuid);
    finish(t('paymentMethodRemoved', 'Payment method removed'), method.name);
  };

  return (
    <FormLayout
      buttons={<SaveButtons isSaving={isSubmitting} onCancel={() => closeWorkspace()} />}
      notice={notice}
      onSubmit={handleSubmit(save)}
    >
      <FieldGrid>
        <TextField
          control={control}
          helperText={method ? undefined : t('paymentMethodNameHelp', 'For example, Cash or Card')}
          label={t('name', 'Name')}
          maxLength={nameLength}
          name="name"
          rules={{ validate: checkName }}
        />
        <TextField
          control={control}
          label={t('descriptionOptional', 'Description (optional)')}
          maxLength={descriptionLength}
          name="description"
        />
      </FieldGrid>
      {method ? (
        <RemovalSection
          explanation={[
            t(
              'removePaymentMethodExplanation',
              'Nobody will be able to pay with it. The payments made with it are kept.',
            ),
            serviceCount
              ? t('pricesOfPaymentMethod', '{{count}} services have a price with it.', { count: serviceCount })
              : '',
          ]
            .filter(Boolean)
            .join(' ')}
          modal="billing-removal-modal"
          obstacle={
            methods.length === 1
              ? t('onlyPaymentMethod', 'It cannot be removed because it is the only one, and nothing could be paid.')
              : undefined
          }
          onRemove={removeThisMethod}
          title={t('removeNamed', 'Remove {{name}}?', {
            interpolation: { escapeValue: false },
            name: method.name,
          })}
        >
          {t('removePaymentMethod', 'Remove payment method')}
        </RemovalSection>
      ) : null}
    </FormLayout>
  );
};

/** Adds a payment method, or changes it. */
const PaymentMethodForm: React.FC<Workspace2DefinitionProps<PaymentMethodFormProps>> = ({
  closeWorkspace,
  workspaceProps,
}) => {
  const { t } = useTranslation();
  const { methodUuid } = workspaceProps ?? {};
  const { data: methods, error: methodsFailure, refresh } = usePaymentMethods();
  const { data: services, error: servicesFailure } = useBillableServices();
  const method = methods?.find(({ uuid }) => uuid === methodUuid);

  return (
    <FormPanel
      closeWorkspace={closeWorkspace}
      error={methodsFailure ?? servicesFailure}
      isGone={Boolean(methodUuid && methods && !method)}
      isLoading={!methods || !services}
      title={methodUuid ? t('editPaymentMethod', 'Edit payment method') : t('addPaymentMethod', 'Add payment method')}
    >
      {(onDirtyChange) => (
        <PaymentMethodEditor
          closeWorkspace={closeWorkspace}
          method={method}
          methods={methods}
          onDirtyChange={onDirtyChange}
          refresh={refresh}
          serviceCount={countServicesWithMethod(services, methodUuid)}
        />
      )}
    </FormPanel>
  );
};

export default PaymentMethodForm;
