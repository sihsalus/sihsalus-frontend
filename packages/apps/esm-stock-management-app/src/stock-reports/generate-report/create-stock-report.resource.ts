import dayjs from 'dayjs';
import { type PickerOption } from '../../core/components/search-picker/search-picker.component';
import { toServerDay } from '../../core/utils/calendar-day';
import { type ReportParameter } from '../ReportType';

export interface ReportFormValues {
  categoryUuid: string;
  date: Date | null;
  destinationUuid: string;
  endDate: Date | null;
  /** How much of the prescriptions was delivered. */
  fulfillment: Array<string>;
  groupBy: 'LocationStockItem' | 'LocationStockItemBatchNo' | 'StockItemOnly';
  includesInside: boolean;
  item: PickerOption | null;
  /** How many items or months. */
  limit: string;
  moving: 'LeastMoving' | 'MostMoving';
  patient: PickerOption | null;
  placeUuid: string;
  reorderPercentage: string;
  sourceUuid: string;
  startDate: Date | null;
  systemName: string;
}

/** The days in which something happened, the ones in which something expires, or the months that a forecast looks at. */
export type PeriodKind = 'days' | 'expirations' | 'history';

export function getPeriodKind(systemName: string): PeriodKind {
  if (systemName === 'STOCK_EXPIRY_REPORT') {
    return 'expirations';
  }
  return ['STOCK_FORECAST_REPORT', 'STOCK_EXPIRY_FORECAST_REPORT'].includes(systemName) ? 'history' : 'days';
}

export function getDefaultPeriod(kind: PeriodKind): { endDate: Date; startDate: Date } {
  const today = dayjs().startOf('day');

  if (kind === 'expirations') {
    return { endDate: today.add(3, 'month').toDate(), startDate: today.toDate() };
  }
  const month = today.startOf('month');
  // The month that has not ended would lower the average of a forecast.
  return kind === 'history'
    ? { endDate: month.subtract(1, 'day').toDate(), startDate: month.subtract(3, 'month').toDate() }
    : { endDate: today.toDate(), startDate: month.toDate() };
}

export const getDefaultLimit = (kind: PeriodKind) => (kind === 'history' ? '4' : '20');

/** A batch expires on a day without an hour, while everything else happens at a moment. */
export function writeStart(day: Date | null, kind: PeriodKind) {
  if (!day) {
    return '';
  }
  return kind === 'expirations' ? toServerDay(day) : dayjs(day).startOf('day').toISOString();
}

/**
 * The server takes the whole day that it has at that moment. Its day starts five hours before the one in Peru, so what
 * is registered today at night would be missing if this were the first moment of the day.
 */
export const writeEnd = (day: Date | null, kind: PeriodKind) =>
  day && kind !== 'expirations' && dayjs(day).isSame(dayjs(), 'day') ? new Date().toISOString() : writeStart(day, kind);

export interface ReportAnswer {
  label: string;
  parameter: ReportParameter;
  /** What the list of reports shows of the answer. */
  text: string;
  value: string;
}

const inOneLine = (text: string) => text.replace(/\s+/g, ' ').trim();

/** The server reads one line for each value, as in a file of properties. */
export const writeParameters = (systemName: string, answers: Array<ReportAnswer>) =>
  [
    `param.report=${systemName}`,
    ...answers.flatMap(({ label, parameter, text, value }) => [
      `param.${parameter}.value=${value}`,
      `param.${parameter}.value.desc=${inOneLine(text)}`,
      `param.${parameter}.description=${inOneLine(label)}`,
    ]),
  ].join('\r\n');
