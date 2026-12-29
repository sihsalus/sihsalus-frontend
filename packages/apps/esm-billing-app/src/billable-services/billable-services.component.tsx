import { Tag } from '@carbon/react';
import { launchWorkspace2, useConfig } from '@openmrs/esm-framework';
import { ListFilter, ListPage, matchesSearch, RowNote, useLocalPages } from '@openmrs/esm-patient-common-lib';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type BillingConfig } from '../config-schema';
import { convertToCurrency } from '../helpers';
import { type BillableService, type ServicePrice } from '../types';
import { useBillableServices } from './billable-service.resource';
import { type BillableServiceFormProps } from './billable-service-form/billable-service-form.workspace';
import styles from './billable-services.scss';
import { AddButton, EditableName } from './edit-access.component';

const openServiceForm = (props: BillableServiceFormProps) => launchWorkspace2('billable-service-form', props);

/** The amounts of a service, each one with the payment methods that share it. */
function groupPrices(prices: Array<ServicePrice>) {
  const methods = new Map<number, Array<string>>();
  for (const { name, paymentMode, price } of prices) {
    const amount = Number(price);
    methods.set(amount, [...(methods.get(amount) ?? []), paymentMode?.name ?? name ?? '']);
  }
  return [...methods]
    .map(([amount, names]) => ({ amount, names: names.filter(Boolean).sort() }))
    .sort((first, second) => first.amount - second.amount);
}

const BillableServices: React.FC = () => {
  const { t } = useTranslation();
  const { defaultCurrency } = useConfig<BillingConfig>();
  const { data: services = [], error, isLoading, refresh } = useBillableServices();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [price, setPrice] = useState('');
  const [type, setType] = useState('');

  const types = [...new Set(services.flatMap(({ serviceType }) => serviceType?.display ?? []))].sort();
  const found = services.filter(
    ({ concept, name, servicePrices, serviceStatus, serviceType, shortName }) =>
      (!status || serviceStatus === status) &&
      (!price || servicePrices.length > 0 === (price === 'with')) &&
      (!type || serviceType?.display === type) &&
      matchesSearch([name, shortName, concept?.display].join(' '), search),
  );
  const pages = useLocalPages(found, JSON.stringify([search, status, price, type]));
  const missingPrices = services.filter(
    ({ servicePrices, serviceStatus }) => serviceStatus === 'ENABLED' && !servicePrices.length,
  ).length;

  return (
    <ListPage<BillableService>
      {...pages}
      actions={<AddButton onClick={() => openServiceForm({})}>{t('addService', 'Add service')}</AddButton>}
      columns={[
        {
          header: t('service', 'Service'),
          key: 'service',
          render: ({ name, shortName, uuid }) => (
            <>
              <EditableName onClick={() => openServiceForm({ serviceUuid: uuid })}>{name}</EditableName>
              {shortName ? <RowNote>{shortName}</RowNote> : null}
            </>
          ),
        },
        {
          header: t('price', 'Price'),
          key: 'price',
          render: ({ servicePrices }) =>
            servicePrices.length ? (
              <ul className={styles.prices}>
                {groupPrices(servicePrices).map(({ amount, names }) => (
                  <li key={amount}>
                    <span className={styles.amount}>{convertToCurrency(amount, defaultCurrency)}</span>
                    <RowNote>{names.join(', ')}</RowNote>
                  </li>
                ))}
              </ul>
            ) : (
              <RowNote>{t('noPrice', 'No price')}</RowNote>
            ),
        },
        {
          header: t('status', 'Status'),
          key: 'status',
          render: ({ serviceStatus }) =>
            serviceStatus === 'ENABLED' ? (
              <Tag size="md" type="green">
                {t('enabled', 'Enabled')}
              </Tag>
            ) : (
              <Tag size="md" type="gray">
                {t('disabled', 'Disabled')}
              </Tag>
            ),
        },
        ...(services.some(({ concept }) => concept)
          ? [
              {
                header: t('chargedWithExam', 'Charged when ordering'),
                key: 'concept',
                render: ({ concept }: BillableService) => concept?.display,
              },
            ]
          : []),
        ...(types.length
          ? [
              {
                header: t('type', 'Type'),
                key: 'type',
                render: ({ serviceType }: BillableService) => serviceType?.display,
              },
            ]
          : []),
      ]}
      description={
        missingPrices
          ? t('servicesWithoutPrice', '{{count}} enabled services have no price', { count: missingPrices })
          : undefined
      }
      emptyText={t('noServices', 'No services have been added yet.')}
      error={error}
      filters={
        <>
          <ListFilter
            label={t('status', 'Status')}
            onChange={setStatus}
            options={[
              { label: t('enabled', 'Enabled'), value: 'ENABLED' },
              { label: t('disabled', 'Disabled'), value: 'DISABLED' },
            ]}
            value={status}
          />
          <ListFilter
            label={t('price', 'Price')}
            onChange={setPrice}
            options={[
              { label: t('withPrice', 'With a price'), value: 'with' },
              { label: t('noPrice', 'No price'), value: 'without' },
            ]}
            value={price}
          />
          {types.length ? (
            <ListFilter
              label={t('type', 'Type')}
              onChange={setType}
              options={types.map((name) => ({ label: name, value: name }))}
              value={type}
            />
          ) : null}
        </>
      }
      isFiltered={services.length > 0}
      isLoading={isLoading}
      onClear={() => {
        setSearch('');
        setStatus('');
        setPrice('');
        setType('');
      }}
      onRefresh={refresh}
      search={{ label: t('searchServices', 'Search services'), onChange: setSearch, value: search }}
      title={t('services', 'Services')}
    />
  );
};

export default BillableServices;
