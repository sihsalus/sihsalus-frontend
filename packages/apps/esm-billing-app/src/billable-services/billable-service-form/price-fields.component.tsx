import { Button } from '@carbon/react';
import { FieldGrid, FormSection, InlineNotice, parseDecimal, TextField } from '@openmrs/esm-patient-common-lib';
import React from 'react';
import { type UseFormReturn, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { type ServicePrice } from '../../types';
import { type PaymentMethod } from '../billable-service.resource';
import { type ServiceFormValues } from './billable-service-form.workspace';

interface PriceField {
  amount: string;
  /** Nobody can pay with it any more, but the service still has a price for it. */
  isRemoved: boolean;
  methodName: string;
  methodUuid?: string;
  priceUuid?: string;
}

/** A field for each payment method, and one more for each saved price that would be lost without it. */
export function getPriceFields(methods: Array<PaymentMethod>, prices: Array<ServicePrice> = []): Array<PriceField> {
  const others = [...prices];
  const fields = methods.map(({ name, uuid }) => {
    const index = others.findIndex(({ paymentMode }) => paymentMode?.uuid === uuid);
    const [price] = index < 0 ? [] : others.splice(index, 1);
    return {
      amount: price ? Number(price.price).toFixed(2) : '',
      isRemoved: false,
      methodName: name,
      methodUuid: uuid,
      priceUuid: price?.uuid,
    };
  });

  return [
    ...fields,
    ...others.map(({ name, paymentMode, price, uuid }) => ({
      amount: Number(price).toFixed(2),
      isRemoved: !methods.some((method) => method.uuid === paymentMode?.uuid),
      methodName: paymentMode?.name ?? name ?? '',
      methodUuid: paymentMode?.uuid,
      priceUuid: uuid,
    })),
  ];
}

interface PriceFieldsProps {
  currency: string;
  fields: Array<PriceField>;
  form: UseFormReturn<ServiceFormValues>;
}

/** What a service costs with each payment method. */
export const PriceFields: React.FC<PriceFieldsProps> = ({
  currency,
  fields,
  form: { control, setFocus, setValue },
}) => {
  const { t } = useTranslation();
  const typed = useWatch({ control, name: 'prices' });
  const amounts = new Set(typed.map(parseDecimal).filter(Boolean));
  const [amount] = typed.filter(parseDecimal);
  const blanks = fields.flatMap(({ isRemoved }, index) => (isRemoved || typed[index].trim() ? [] : [index]));

  const checkAmount = (text: string) =>
    !text.trim() || parseDecimal(text) > 0 || t('invalidPrice', 'Enter an amount above zero, such as 12.50');

  const copyAmount = () => {
    for (const index of blanks) {
      setValue(`prices.${index}`, amount, { shouldDirty: true, shouldValidate: true });
    }
    // The button is no longer there, so the focus goes to the first price that it filled.
    setFocus(`prices.${blanks[0]}`);
  };

  return (
    <FormSection
      description={
        fields.length
          ? t('pricesHelp', 'Leave blank the payment methods that are not used with this service.')
          : undefined
      }
      title={t('pricesInCurrency', 'Prices ({{currency}})', { currency, interpolation: { escapeValue: false } })}
    >
      {fields.length ? (
        <FieldGrid size="short">
          {fields.map(({ isRemoved, methodName, methodUuid, priceUuid }, index) => (
            <TextField
              control={control}
              helperText={isRemoved ? t('removedPaymentMethodHelp', 'This payment method was removed.') : undefined}
              inputMode="decimal"
              key={priceUuid ?? methodUuid}
              label={methodName || t('price', 'Price')}
              name={`prices.${index}`}
              rules={{ validate: checkAmount }}
            />
          ))}
        </FieldGrid>
      ) : (
        <InlineNotice
          subtitle={t('noPaymentMethodsHelp', 'Add one in Payment methods before setting a price.')}
          title={t('noPaymentMethods', 'No payment methods have been added yet.')}
        />
      )}
      {amounts.size === 1 && blanks.length ? (
        <Button kind="ghost" onClick={copyAmount} size="sm">
          {t('samePrice', 'Same price for the rest')}
        </Button>
      ) : null}
    </FormSection>
  );
};
