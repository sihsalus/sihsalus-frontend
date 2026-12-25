import { getLocale } from '@openmrs/esm-framework';

export function formatQuantity(quantity: number, unit?: string | null) {
  return [Number(quantity).toLocaleString(getLocale()), unit].filter(Boolean).join(' ');
}
