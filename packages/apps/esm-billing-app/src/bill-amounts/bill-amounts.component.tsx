import { formatDatetime } from '@openmrs/esm-framework';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { type AmountRow, AmountTable } from '../amount-table/amount-table.component';
import { type Bill } from '../billing.resource';
import { useAmountFormat } from '../helpers';

interface BillLinesProps {
  bill: Bill;
  renderAction?: (row: AmountRow) => React.ReactNode;
}

/** What is charged in a bill, and what remains to be paid of it. */
export const BillLines: React.FC<BillLinesProps> = ({ bill, renderAction }) => {
  const { t } = useTranslation();
  const formatAmount = useAmountFormat();
  const { discount, due, lines, paid, total } = bill;

  return (
    <AmountTable
      emptyText={t('billWithoutServices', 'Without services')}
      header={t('service', 'Service')}
      label={t('services', 'Services')}
      renderAction={renderAction}
      rows={lines.map(({ amount, name, price, priceName, quantity, uuid }) => ({
        amount,
        name,
        notes: [[`${quantity} × ${formatAmount(price)}`, priceName].filter(Boolean).join(' · ')],
        uuid,
      }))}
      totals={[
        { amount: total, name: t('total', 'Total') },
        ...(discount ? [{ amount: discount, name: t('discount', 'Discount') }] : []),
        { amount: paid, name: t('paidAmount', 'Paid') },
        { amount: due, isMain: true, name: t('balance', 'Balance') },
      ]}
    />
  );
};

/** The payments of a bill, the first one first. */
export const BillPayments: React.FC<{ bill: Bill }> = ({ bill }) => {
  const { t } = useTranslation();
  const formatAmount = useAmountFormat();

  return (
    <AmountTable
      header={t('paymentMethod', 'Payment method')}
      label={t('payments', 'Payments')}
      rows={bill.payments.map(({ amount, change, date, method, receivedBy, uuid }) => ({
        amount,
        name: method,
        notes: [
          formatDatetime(date, { noToday: true }),
          ...(receivedBy
            ? [t('receivedBy', 'Received by {{name}}', { interpolation: { escapeValue: false }, name: receivedBy })]
            : []),
          ...(change
            ? [
                t('handedOverAndChange', 'Handed over {{handedOver}}, change {{change}}', {
                  change: formatAmount(change),
                  handedOver: formatAmount(amount + change),
                  interpolation: { escapeValue: false },
                }),
              ]
            : []),
        ],
        uuid,
      }))}
    />
  );
};
