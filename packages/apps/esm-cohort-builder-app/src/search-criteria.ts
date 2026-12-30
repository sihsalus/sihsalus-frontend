import dayjs from 'dayjs';
import type { TFunction } from 'i18next';
import type { DropdownValue } from './types';

export interface SearchValue {
  livingStatus?: string;
  name: string;
  value?: unknown;
}

/** What somebody left empty. Zero is an answer: the age of a newborn. */
export const isBlank = (value: unknown) =>
  value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0);

/** The number of a field, which may be empty. */
export const toNumber = (value: number | string): number | '' => (value === '' ? '' : Number(value));

export const toValues = (options: Array<DropdownValue> | null | undefined) => (options ?? []).map(({ value }) => value);

/** The first and the last instant of a day here: the server may be in another time zone. */
export const startOfDay = (date?: Date | null) => (date ? dayjs(date).startOf('day').format() : '');
export const endOfDay = (date?: Date | null) => (date ? dayjs(date).endOf('day').format() : '');

const join = (options: Array<DropdownValue> | null | undefined) => (options ?? []).map(({ label }) => label).join(', ');

const showDay = (date?: Date | null) => (date ? dayjs(date).format('DD/MM/YYYY') : '');

const describeRange = (from: number | string, to: number | string, t: TFunction) => {
  if (!isBlank(from) && !isBlank(to)) {
    return `${from} - ${to}`;
  }
  if (!isBlank(from)) {
    return t('fromValue', 'from {{value}}', { value: from, interpolation: { escapeValue: false } });
  }
  return isBlank(to) ? '' : t('upToValue', 'up to {{value}}', { value: to, interpolation: { escapeValue: false } });
};

type Part = [label: string, value: string];

/** Says what was searched, only with what was filled in: it is the text of the history and of the file. */
export const describeSearch = (parts: Array<Part>) =>
  parts
    .filter(([, value]) => value)
    .map(([label, value]) => `${label}: ${value}`)
    .join('; ');

export const inWords = {
  days: (from: Date | null | undefined, to: Date | null | undefined, t: TFunction) =>
    describeRange(showDay(from), showDay(to), t),
  numbers: describeRange,
  options: join,
};
