import {
  calculatePatientAgeInMonths,
  calendarDateToLocalDate,
  getLocale,
  parsePatientBirthdate,
} from '@openmrs/esm-utils';
import dayjs from 'dayjs';

export function getAgeInMonths(birthdate?: string | null): number | null {
  const date = birthdate ? parsePatientBirthdate(birthdate) : null;
  return date && calculatePatientAgeInMonths(date);
}

/** Writes "36 años", "3 años 2 meses", "8 meses" or, in the first month, "12 días". */
export function formatShortAge(birthdate?: string | null): string {
  const date = birthdate ? parsePatientBirthdate(birthdate) : null;
  const totalMonths = getAgeInMonths(birthdate);
  if (!date || totalMonths == null) return '';

  const format = (value: number, unit: 'day' | 'month' | 'year') =>
    new Intl.NumberFormat(getLocale(), { style: 'unit', unit, unitDisplay: 'long' }).format(value);
  if (totalMonths === 0) return format(dayjs().diff(calendarDateToLocalDate(date), 'day'), 'day');

  const years = Math.floor(totalMonths / 12);
  // From 5 years on, the months change neither the triage limits nor who the patient is.
  const months = years < 5 ? totalMonths % 12 : 0;
  return [years > 0 && format(years, 'year'), months > 0 && format(months, 'month')].filter(Boolean).join(' ');
}
