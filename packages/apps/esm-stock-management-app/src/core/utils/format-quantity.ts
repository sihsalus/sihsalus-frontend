import { getLocale } from '@openmrs/esm-framework';

const formatNumber = (value: number | string) => Number(value).toLocaleString(getLocale());

export function formatQuantity(quantity: number, unit?: string | null) {
  return [formatNumber(quantity), unit].filter(Boolean).join(' ');
}

/** A package says how many single units it holds: "Caja × 100". */
export function formatUnit(name: string, size?: number | string | null) {
  return size && Number(size) !== 1 ? `${name} × ${formatNumber(size)}` : name;
}
