import { Button } from '@carbon/react';
import {
  ConfigurableLink,
  isDesktop,
  launchWorkspace2,
  useLayoutType,
  userHasAccess,
  useSession,
} from '@openmrs/esm-framework';
import { ListPage, useLocalPages, usePatientChartStore } from '@openmrs/esm-patient-common-lib';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { BillLines, BillPayments } from '../bill-amounts/bill-amounts.component';
import { useBillColumns } from '../bill-columns/use-bill-columns';
import { type Bill, usePatientBills } from '../billing.resource';
import { type BillingFormProps } from '../billing-form/billing-form.workspace';
import { billingPrivilege, chartBillingEditPrivilege } from '../constants';
import styles from './bill-history.scss';

/** The bills of a patient, in their chart. */
const BillHistory: React.FC<{ patientUuid: string }> = ({ patientUuid }) => {
  const { t } = useTranslation();
  const columns = useBillColumns();
  const session = useSession();
  const size = isDesktop(useLayoutType()) ? 'md' : 'lg';
  const { visitContext } = usePatientChartStore(patientUuid);
  const { data: bills, error, isLoading, refresh } = usePatientBills(patientUuid);
  const { pagination, rows } = useLocalPages(bills, '');
  // The bill opens where it is charged, which not everybody who sees the chart can do.
  const opensBills = userHasAccess(billingPrivilege, session?.user);

  const addBill = () => {
    const formProps: BillingFormProps = { patientUuid, visitUuid: visitContext?.uuid };
    launchWorkspace2('billing-form-workspace', formProps);
  };

  return (
    <ListPage<Bill>
      actions={
        userHasAccess(chartBillingEditPrivilege, session?.user) ? (
          <Button onClick={addBill} size={size}>
            {t('newBill', 'New bill')}
          </Button>
        ) : null
      }
      columns={[
        columns.number(
          ({ number, uuid }) =>
            opensBills ? (
              <ConfigurableLink
                className={styles.bill}
                to={`${globalThis.getOpenmrsSpaBase()}home/billing/patient/${patientUuid}/${uuid}`}
              >
                {number}
              </ConfigurableLink>
            ) : (
              number
            ),
          false,
        ),
        columns.balance,
        columns.state,
        columns.services,
      ]}
      details={{
        getName: ({ number }) => t('billNumber', 'Bill {{number}}', { interpolation: { escapeValue: false }, number }),
        render: (bill) => (
          <div className={styles.details}>
            <BillLines bill={bill} />
            {bill.payments.length ? <BillPayments bill={bill} /> : null}
          </div>
        ),
      }}
      emptyText={t('noBillsOfPatient', 'This patient has no bills.')}
      error={error}
      isLoading={isLoading}
      onRefresh={refresh}
      pagination={pagination}
      rows={rows}
      title={t('billingHistory', 'Billing history')}
    />
  );
};

export default BillHistory;
