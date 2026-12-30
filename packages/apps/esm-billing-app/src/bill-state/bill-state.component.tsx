import { Tag, type TagProps } from '@carbon/react';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { type BillState } from '../billing.resource';

const colors: Record<BillState, TagProps<'div'>['type']> = {
  cancelled: 'gray',
  exempted: 'gray',
  nothingToPay: 'gray',
  paid: 'green',
  partlyPaid: 'cyan',
  partlyRefunded: 'gray',
  refunded: 'gray',
  refundRequested: 'purple',
  removed: 'gray',
  replaced: 'gray',
  unpaid: 'blue',
};

export function useBillStateName() {
  const { t } = useTranslation();
  const names: Record<BillState, string> = {
    cancelled: t('billCancelled', 'Cancelled'),
    exempted: t('billExempted', 'Exempted'),
    nothingToPay: t('billNothingToPay', 'Nothing to pay'),
    paid: t('billPaid', 'Paid'),
    partlyPaid: t('billPartlyPaid', 'Partly paid'),
    partlyRefunded: t('billPartlyRefunded', 'Partly refunded'),
    refunded: t('billRefunded', 'Refunded'),
    refundRequested: t('billRefundRequested', 'Refund requested'),
    removed: t('removedBill', 'Removed'),
    replaced: t('billReplaced', 'Replaced by another'),
    unpaid: t('billUnpaid', 'To be paid'),
  };
  return (state: BillState) => names[state];
}

export const BillStateTag: React.FC<{ state: BillState }> = ({ state }) => (
  <Tag size="md" type={colors[state]}>
    {useBillStateName()(state)}
  </Tag>
);
