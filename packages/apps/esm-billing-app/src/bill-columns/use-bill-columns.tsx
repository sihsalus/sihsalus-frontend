import { formatDatetime } from '@openmrs/esm-framework';
import { RowNote } from '@openmrs/esm-patient-common-lib';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { BillStateTag } from '../bill-state/bill-state.component';
import { type Bill, roundToCents, summarizeLines } from '../billing.resource';
import { useAmountFormat } from '../helpers';
import styles from './bill-columns.scss';

const BillBalance: React.FC<{ bill: Bill }> = ({ bill: { discount, due, total } }) => {
  const { t } = useTranslation();
  const formatAmount = useAmountFormat();
  const price = roundToCents(total - discount);

  return (
    <>
      <span className={styles.balance}>{formatAmount(due)}</span>
      {price === due ? null : (
        <RowNote>
          <span className={styles.oneLine}>
            {t('ofAmount', 'of {{amount}}', {
              amount: formatAmount(price),
              interpolation: { escapeValue: false },
            })}
          </span>
        </RowNote>
      )}
    </>
  );
};

/** What every list of bills says about each one. */
export function useBillColumns() {
  const { t } = useTranslation();

  return {
    balance: {
      header: t('balance', 'Balance'),
      key: 'balance',
      render: (bill: Bill) => <BillBalance bill={bill} />,
      text: 'short' as const,
    },
    /** The number may be a link, and the place where it is charged is not always known. */
    number: (renderNumber: (bill: Bill) => React.ReactNode, showsCashPoint: boolean) => ({
      header: t('bill', 'Bill'),
      key: 'number',
      render: (bill: Bill) => (
        <>
          {renderNumber(bill)}
          <RowNote>
            <span className={styles.oneLine}>{formatDatetime(bill.date)}</span>
          </RowNote>
          {showsCashPoint && bill.cashPoint ? <RowNote>{bill.cashPoint.name}</RowNote> : null}
        </>
      ),
      text: 'long' as const,
    }),
    services: {
      header: t('services', 'Services'),
      key: 'services',
      render: ({ lines }: Bill) => summarizeLines(lines) || t('billWithoutServices', 'Without services'),
      text: 'long' as const,
    },
    state: {
      header: t('status', 'Status'),
      key: 'state',
      render: ({ state }: Bill) => <BillStateTag state={state} />,
    },
  };
}
