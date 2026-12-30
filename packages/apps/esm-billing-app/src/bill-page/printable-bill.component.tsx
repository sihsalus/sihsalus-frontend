import { formatDatetime, interpolateUrl, useConfig, useSession } from '@openmrs/esm-framework';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { BillLines, BillPayments } from '../bill-amounts/bill-amounts.component';
import { useBillStateName } from '../bill-state/bill-state.component';
import { type Bill } from '../billing.resource';
import { type BillingConfig } from '../config-schema';
import styles from './printable-bill.scss';

interface PrintableBillProps {
  bill: Bill;
  printedOn: Date;
}

/** The bill on paper, for the patient. */
export const PrintableBill = React.forwardRef<HTMLDivElement, PrintableBillProps>(function PrintableBill(
  { bill, printedOn },
  ref,
) {
  const { t } = useTranslation();
  const { country, logo } = useConfig<BillingConfig>();
  const session = useSession();
  const getStateName = useBillStateName();
  const { cashPoint, date, number, patient, payments, state } = bill;

  const facts = [
    { name: t('patient', 'Patient'), value: patient.name },
    { name: t('patientIdentifier', 'Patient identifier'), value: patient.identifier },
    { name: t('date', 'Date'), value: formatDatetime(date, { noToday: true }) },
    { name: t('cashPoint', 'Cash point'), value: cashPoint?.name },
    { name: t('status', 'Status'), value: getStateName(state) },
  ];

  return (
    <div className={styles.document} ref={ref}>
      <header className={styles.header}>
        {logo.src ? <img alt={logo.alt} src={interpolateUrl(logo.src)} /> : null}
        <div>
          <p className={styles.facility}>{session?.sessionLocation?.display}</p>
          <p>{country}</p>
        </div>
      </header>
      <h1>
        {t('billStatement', 'Statement of the bill {{number}}', { interpolation: { escapeValue: false }, number })}
      </h1>
      <dl className={styles.facts}>
        {facts
          .filter(({ value }) => value)
          .map(({ name, value }) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{value}</dd>
            </div>
          ))}
      </dl>
      <BillLines bill={bill} />
      {payments.length ? (
        <>
          <h2>{t('payments', 'Payments')}</h2>
          <BillPayments bill={bill} />
        </>
      ) : null}
      <footer className={styles.footer}>
        <p>
          {t('internalDocument', 'Internal document of the facility. It does not replace a tax invoice or receipt.')}
        </p>
        <p>{t('printedOn', 'Printed on {{date}}', { date: formatDatetime(printedOn, { noToday: true }) })}</p>
      </footer>
    </div>
  );
});
