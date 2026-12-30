import { type Order, splitOrderPriority } from '@openmrs/esm-patient-common-lib';
import { useTranslation } from 'react-i18next';

export interface OrderNote {
  label: string;
  value: string;
}

/** Reads what the professional wrote in an order and, if it was cancelled, why. */
export function useOrderNotes(): (order: Order) => Array<OrderNote> {
  const { t } = useTranslation();

  return ({ fulfillerComment, fulfillerStatus, instructions, orderReasonNonCoded, quantity, quantityUnits, type }) =>
    [
      {
        label:
          type === 'drugorder' ? t('indication', 'Indication') : t('presumptiveDiagnosis', 'Presumptive diagnosis'),
        value: orderReasonNonCoded,
      },
      {
        label: t('quantity', 'Quantity'),
        value: quantity ? [quantity, quantityUnits?.display].filter(Boolean).join(' ') : '',
      },
      { label: t('instructions', 'Instructions'), value: splitOrderPriority(instructions).instructions },
      {
        label: t('reasonForCancellation', 'Reason for cancellation'),
        value: fulfillerStatus === 'DECLINED' ? fulfillerComment : '',
      },
    ].filter(({ value }) => value);
}
