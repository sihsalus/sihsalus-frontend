import { useConfig } from '@openmrs/esm-framework';
import { type BillingConfig } from '../config-schema';

/** The language of the application as it is written in the country of a currency, which its first two letters say. */
const getCurrencyLocale = (currency?: string) => {
  const language = globalThis.i18next?.language?.substring(0, 2);
  return language && currency ? new Intl.Locale(language, { region: currency.slice(0, 2) }) : language;
};

const getCurrencyFormat = (currency?: string) =>
  new Intl.NumberFormat(getCurrencyLocale(currency), { currency, minimumFractionDigits: 2, style: 'currency' });

/** How a currency is written beside an amount, such as S/ for PEN. */
export const getCurrencySymbol = (currency: string) =>
  getCurrencyFormat(currency)
    .formatToParts(0)
    .find(({ type }) => type === 'currency')?.value ?? currency;

export const convertToCurrency = (amountToConvert: number, currencyType?: string) => {
  let formattedAmount = getCurrencyFormat(currencyType).format(Math.abs(amountToConvert));

  if (amountToConvert < 0) {
    formattedAmount = `(${formattedAmount})`;
  }

  return formattedAmount;
};

/** Writes an amount in the currency of the hospital. */
export function useAmountFormat() {
  const { defaultCurrency } = useConfig<BillingConfig>();
  return (amount: number) => convertToCurrency(amount, defaultCurrency);
}
