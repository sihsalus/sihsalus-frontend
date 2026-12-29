import { WarningAltFilled } from '@carbon/react/icons';
import classNames from 'classnames';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { formatLongDay, formatWeekday, getDaysOfMonth, getWeekday } from '../dates';
import { countWorkedHours, type Shift, shiftKinds, sortByStart } from '../roster';
import { useShiftNames } from '../use-shift-names';
import styles from './roster-table.scss';

export interface RosterRow {
  name: string;
  needsReview?: boolean;
  shifts: Array<Shift>;
  uuid: string;
}

interface RosterTableProps {
  /** The table of the paper fits in its page, and does not show to everybody what has to be reviewed. */
  isPrinted?: boolean;
  label: string;
  month: string;
  renderName: (row: RosterRow) => React.ReactNode;
  rows: Array<RosterRow>;
}

/** The month of each person in a row, with a column for each day, as in the format of the norm (Anexo 2). */
export const RosterTable: React.FC<RosterTableProps> = ({ isPrinted, label, month, renderName, rows }) => {
  const { t } = useTranslation();
  const { kinds, statuses } = useShiftNames();
  const days = getDaysOfMonth(month);

  const describe = ({ endTime, kind, locationName, startTime, status }: Shift) =>
    [`${kinds[kind]}, ${startTime} - ${endTime}`, locationName, statuses[status]].join(', ');

  const renderShift = (shift: Shift) => (
    <span className={classNames(styles.shift, styles[shift.status])} key={shift.id} title={describe(shift)}>
      <span aria-hidden="true">{shiftKinds[shift.kind].code}</span>
      <span className="cds--visually-hidden">{describe(shift)}</span>
    </span>
  );

  return (
    <table aria-label={label} className={classNames(styles.table, { [styles.printed]: isPrinted })}>
      <thead>
        <tr>
          <th className={styles.name} scope="col">
            {t('professional', 'Profesional')}
          </th>
          {days.map((day) => (
            <th className={classNames({ [styles.sunday]: getWeekday(day) === 0 })} key={day} scope="col">
              <span className="cds--visually-hidden">{formatLongDay(day)}</span>
              <span aria-hidden="true" className={styles.day}>
                <span>{formatWeekday(day, 'narrow')}</span>
                {Number(day.slice(-2))}
              </span>
            </th>
          ))}
          <th scope="col">{t('shifts', 'Turnos')}</th>
          <th scope="col">{t('hours', 'Horas')}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          const shifts = sortByStart(row.shifts);

          return (
            <tr key={row.uuid}>
              <th className={styles.name} scope="row">
                {renderName(row)}
              </th>
              {days.map((day) => (
                <td className={classNames({ [styles.sunday]: getWeekday(day) === 0 })} key={day}>
                  {shifts.filter(({ date }) => date === day).map(renderShift)}
                </td>
              ))}
              <td className={styles.total}>{shifts.filter(({ status }) => status !== 'suspended').length}</td>
              <td className={styles.total}>
                <span className={styles.hours}>
                  {row.needsReview && !isPrinted ? (
                    <WarningAltFilled aria-label={t('toReview', 'Por revisar')} className={styles.warning} />
                  ) : null}
                  {Number(countWorkedHours(shifts).toFixed(1))}
                </span>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
};

/** What each letter of the table means. */
export const RosterLegend: React.FC<{ isPrinted?: boolean; shifts: Array<Shift> }> = ({ isPrinted, shifts }) => {
  const { t } = useTranslation();
  const { kinds, statuses } = useShiftNames();
  const used = new Set(shifts.map(({ kind }) => kind));

  return (
    <ul aria-label={t('legend', 'Leyenda')} className={styles.legend}>
      {(Object.keys(shiftKinds) as Array<keyof typeof shiftKinds>)
        .filter((kind) => used.has(kind))
        .map((kind) => (
          <li key={kind}>
            <b>{shiftKinds[kind].code}</b> {kinds[kind]}
          </li>
        ))}
      {isPrinted
        ? null
        : (['published', 'draft', 'suspended'] as const).map((status) => (
            <li key={status}>
              <span aria-hidden="true" className={classNames(styles.shift, styles[status])}>
                M
              </span>
              {statuses[status]}
            </li>
          ))}
    </ul>
  );
};
