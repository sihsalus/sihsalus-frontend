import { useConfig, type Workspace2DefinitionProps } from '@openmrs/esm-framework';
import {
  CheckboxField,
  FieldGrid,
  FormLayout,
  FormPanel,
  FormSection,
  type PickerOption,
  parseDecimal,
  SaveButtons,
  SelectField,
  TextField,
  withCurrent,
} from '@openmrs/esm-patient-common-lib';
import React, { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { type BillingConfig } from '../../config-schema';
import { getCurrencySymbol } from '../../helpers';
import { type BillableService } from '../../types';
import {
  nameLength,
  type PaymentMethod,
  saveBillableService,
  useBillableServices,
  usePaymentMethods,
  useServiceTypes,
} from '../billable-service.resource';
import { useRecordForm } from '../use-record-form';
import { ExamField } from './exam-field.component';
import { getPriceFields, PriceFields } from './price-fields.component';

export interface BillableServiceFormProps {
  /** The service to change. Without it, the form adds a new one. */
  serviceUuid?: string;
}

export interface ServiceFormValues {
  exam: PickerOption | null;
  isEnabled: boolean;
  name: string;
  /** What was typed for each price, in the order of their fields. */
  prices: Array<string>;
  shortName: string;
  type: string;
}

interface ServiceEditorProps extends Pick<Workspace2DefinitionProps, 'closeWorkspace'> {
  methods: Array<PaymentMethod>;
  onDirtyChange: (isDirty: boolean) => void;
  refresh: () => void;
  service?: BillableService;
  services: Array<BillableService>;
  types: ReturnType<typeof useServiceTypes>['data'];
}

const ServiceEditor: React.FC<ServiceEditorProps> = ({
  closeWorkspace,
  methods,
  onDirtyChange,
  refresh,
  service,
  services,
  types,
}) => {
  const { t } = useTranslation();
  const { defaultCurrency } = useConfig<BillingConfig>();
  const { checkName, notice, send } = useRecordForm({
    closeWorkspace,
    records: services,
    refresh,
    uuid: service?.uuid,
  });
  // The fields stay the same while somebody types in them, even if the list of payment methods changes.
  const [priceFields] = useState(() => getPriceFields(methods, service?.servicePrices));
  const { concept, serviceType } = service ?? {};
  const form = useForm<ServiceFormValues>({
    defaultValues: {
      exam: concept ? { name: concept.display, uuid: concept.uuid } : null,
      isEnabled: service?.serviceStatus !== 'DISABLED',
      name: service?.name ?? '',
      prices: priceFields.map(({ amount }) => amount),
      shortName: service?.shortName ?? '',
      type: serviceType?.uuid ?? '',
    },
  });
  const {
    control,
    formState: { isDirty, isSubmitting },
    handleSubmit,
  } = form;

  useEffect(() => onDirtyChange(isDirty), [isDirty, onDirtyChange]);

  const findServiceName = (examUuid: string) =>
    services.find(
      (other) => other.uuid !== service?.uuid && other.serviceStatus === 'ENABLED' && other.concept?.uuid === examUuid,
    )?.name;

  const save = ({ exam, isEnabled, prices, type, ...values }: ServiceFormValues) => {
    const name = values.name.trim();
    const change = saveBillableService(
      {
        concept: exam?.uuid ?? null,
        name,
        servicePrices: priceFields.flatMap(({ methodName, methodUuid, priceUuid }, index) => {
          const price = parseDecimal(prices[index]);
          return price ? [{ name: methodName, paymentMode: methodUuid, price, uuid: priceUuid }] : [];
        }),
        serviceStatus: isEnabled ? 'ENABLED' : 'DISABLED',
        // A type that cannot be chosen here stays as it is.
        ...(types.length ? { serviceType: type || null } : {}),
        shortName: values.shortName.trim(),
      },
      service?.uuid,
    );
    return send(change, name, {
      accepted: t('serviceSaved', 'Service saved'),
      refused: t('serviceNotSaved', 'The service could not be saved'),
    });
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
          label={t('name', 'Name')}
          maxLength={nameLength}
          name="name"
          rules={{ validate: checkName }}
        />
        <TextField
          control={control}
          label={t('shortNameOptional', 'Short name (optional)')}
          maxLength={nameLength}
          name="shortName"
        />
        {types.length ? (
          <SelectField
            control={control}
            label={t('typeOptional', 'Type (optional)')}
            name="type"
            options={withCurrent(
              types.map(({ display, uuid }) => ({ label: display, value: uuid })),
              serviceType?.display,
              serviceType?.uuid,
            )}
          />
        ) : null}
        {service ? (
          <CheckboxField
            control={control}
            helperText={t('enabledServiceHelp', 'A disabled service can no longer be added to a bill.')}
            label={t('enabled', 'Enabled')}
            name="isEnabled"
          />
        ) : null}
      </FieldGrid>
      <PriceFields currency={getCurrencySymbol(defaultCurrency)} fields={priceFields} form={form} />
      <FormSection
        description={t(
          'automaticChargeHelp',
          'Each time this exam is ordered, the service is added to a pending bill of the patient.',
        )}
        title={t('automaticCharge', 'Automatic charge')}
      >
        <ExamField control={control} findServiceName={findServiceName} />
      </FormSection>
    </FormLayout>
  );
};

/** Adds a service that can be charged, or changes it. Services are disabled instead of removed: the bills name them. */
const BillableServiceForm: React.FC<Workspace2DefinitionProps<BillableServiceFormProps>> = ({
  closeWorkspace,
  workspaceProps,
}) => {
  const { t } = useTranslation();
  const { serviceUuid } = workspaceProps ?? {};
  const { data: services, error: servicesFailure, refresh } = useBillableServices();
  const { data: methods, error: methodsFailure } = usePaymentMethods();
  const { data: types, isLoading: areTypesLoading } = useServiceTypes();
  const service = services?.find(({ uuid }) => uuid === serviceUuid);

  return (
    <FormPanel
      closeWorkspace={closeWorkspace}
      error={servicesFailure ?? methodsFailure}
      isGone={Boolean(serviceUuid && services && !service)}
      isLoading={!services || !methods || areTypesLoading}
      title={serviceUuid ? t('editService', 'Edit service') : t('addService', 'Add service')}
    >
      {(onDirtyChange) => (
        <ServiceEditor
          closeWorkspace={closeWorkspace}
          methods={methods}
          onDirtyChange={onDirtyChange}
          refresh={refresh}
          service={service}
          services={services}
          types={types}
        />
      )}
    </FormPanel>
  );
};

export default BillableServiceForm;
