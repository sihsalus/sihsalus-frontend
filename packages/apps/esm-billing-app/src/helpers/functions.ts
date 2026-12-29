import { getCoreTranslation } from '@openmrs/esm-framework';
import { type LineItem, type Payment } from '../types';

// amount already paid
export function calculateTotalAmountTendered(payments: Array<Payment>) {
  return Array.isArray(payments)
    ? payments.reduce((totalAmount, item) => {
        // Ensure that "amount" property is present and numeric
        if (typeof item.amount === 'number' && item.voided !== true) {
          return totalAmount + item.amount;
        }
        return totalAmount;
      }, 0)
    : 0;
}

// balance
export function calculateTotalBalance(lineItems: Array<LineItem>, payments: Array<Payment>) {
  return Math.min(this.calculateTotalAmount(lineItems) - this.calculateTotalAmountTendered(payments));
}

// total bill
export function calculateTotalAmount(lineItems: Array<LineItem>) {
  return Array.isArray(lineItems)
    ? lineItems.reduce((totalAmount, item) => {
        // Ensure that "price" and "quantity" properties are present and numeric
        if (typeof item.price === 'number' && typeof item.quantity === 'number' && item.voided !== true) {
          return totalAmount + item.price * item.quantity;
        }
        return totalAmount;
      }, 0)
    : 0;
}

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

export const getGender = (gender: string, _t) => {
  switch (gender) {
    case 'male':
      return getCoreTranslation('male');
    case 'female':
      return getCoreTranslation('female');
    case 'other':
      return getCoreTranslation('other');
    case 'unknown':
      return getCoreTranslation('unknown');
    default:
      return gender;
  }
};
