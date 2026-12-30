import { launchWorkspace2, useDebounce, type Workspace2DefinitionProps } from '@openmrs/esm-framework';
import { ListFilter, ListPage, RowNote } from '@openmrs/esm-patient-common-lib';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useBillColumns } from '../bill-columns/use-bill-columns';
import { useCashPoints } from '../billable-services/billable-service.resource';
import { AddButton } from '../billable-services/edit-access.component';
import { type Bill, type BillFilter, useBills } from '../billing.resource';
import { type BillingFormProps } from '../billing-form/billing-form.workspace';
import styles from './bills-table.scss';

/** What whoever charges looks for first. */
export const firstFilter: BillFilter = { cashPoint: '', search: '', state: 'due' };

interface BillsTableProps {
  filter: BillFilter;
  onFilterChange: (filter: BillFilter) => void;
}

const BillsTable: React.FC<BillsTableProps> = ({ filter, onFilterChange }) => {
  const { t } = useTranslation();
  const columns = useBillColumns();
  const { data: cashPoints = [] } = useCashPoints();
  const list = useBills({ ...filter, search: useDebounce(filter.search) });
  const hasSeveralCashPoints = cashPoints.length > 1;
  const isFiltered = Boolean(filter.search || filter.cashPoint || filter.state === 'paid');

  const startBill = () =>
    launchWorkspace2('billing-patient-search-workspace', {
      onPatientSelected: (
        patientUuid: string,
        _patient: fhir.Patient,
        launchChildWorkspace: Workspace2DefinitionProps['launchChildWorkspace'],
      ) => {
        const formProps: BillingFormProps = { opensBill: true, patientUuid };
        launchChildWorkspace('billing-desk-form-workspace', formProps);
      },
      workspaceTitle: t('newBill', 'New bill'),
    });

  return (
    <ListPage<Bill>
      {...list}
      actions={<AddButton onClick={startBill}>{t('newBill', 'New bill')}</AddButton>}
      columns={[
        {
          header: t('patient', 'Patient'),
          key: 'patient',
          render: ({ patient, uuid }) => (
            <>
              <Link className={styles.bill} to={`/patient/${patient.uuid}/${uuid}`}>
                {patient.name}
              </Link>
              <RowNote>{patient.identifier}</RowNote>
            </>
          ),
          text: 'long',
        },
        columns.balance,
        columns.state,
        columns.services,
        columns.number(({ number }) => number, hasSeveralCashPoints),
      ]}
      emptyText={
        filter.state === 'due'
          ? t('noBillsDue', 'There are no bills to be paid.')
          : t('noBills', 'No bills have been made yet.')
      }
      filters={
        <>
          <ListFilter
            label={t('status', 'Status')}
            onChange={(state: BillFilter['state']) => onFilterChange({ ...filter, state })}
            options={[
              { label: t('billUnpaid', 'To be paid'), value: 'due' },
              { label: t('billPaid', 'Paid'), value: 'paid' },
            ]}
            value={filter.state}
          />
          {hasSeveralCashPoints ? (
            <ListFilter
              label={t('cashPoint', 'Cash point')}
              onChange={(cashPoint) => onFilterChange({ ...filter, cashPoint })}
              options={cashPoints.map(({ name, uuid }) => ({ label: name, value: uuid }))}
              value={filter.cashPoint}
            />
          ) : null}
        </>
      }
      isFiltered={isFiltered}
      onClear={() => onFilterChange(firstFilter)}
      search={{
        label: t('searchBills', 'Search by name or identifier of the patient'),
        onChange: (search) => onFilterChange({ ...filter, search }),
        value: filter.search,
      }}
      title={t('bills', 'Bills')}
    />
  );
};

export default BillsTable;
