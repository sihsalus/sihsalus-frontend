import { Button } from '@carbon/react';
import classNames from 'classnames';
import React, { useId } from 'react';
import { type Control, useController } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { formatLongDay, formatMonth, getDaysOfMonth, getWeekday, getWeekdayName, week } from '../dates';
import { type Shift, shiftKinds } from '../roster';
import { useShiftNames } from '../use-shift-names';
import styles from './days-field.scss';
import { type ShiftFormValues } from './shift-form.workspace';

interface DaysFieldProps {
  /** The days when the person already works at the hours of the form. */
  busyDays: ReadonlySet<string>;
  control: Control<ShiftFormValues>;
  /** Whether only one day can be chosen, to move a shift to another one. */
  isSingle: boolean;
  month: string;
  /** What the person already has in the month, which is seen in each day. */
  shifts: Array<Shift>;
}

/** The days of a month, as a calendar where one or several can be chosen. */
export const DaysField: React.FC<DaysFieldProps> = ({ busyDays, control, isSingle, month, shifts }) => {
  const { t } = useTranslation();
  const { kinds } = useShiftNames();
  const messageId = useId();
  const days = getDaysOfMonth(month);
  const { field, fieldState } = useController({
    control,
    name: 'days',
    rules: {
      validate: (chosen: Array<string>) => {
        const repeated = chosen.filter((day) => busyDays.has(day));
        if (repeated.length) {
          return t('daysAlreadyTaken', 'Ya tiene un turno a esa hora: días {{days}}.', {
            days: repeated.map((day) => Number(day.slice(-2))).join(', '),
          });
        }
        return chosen.length > 0 || t('chooseDays', 'Elija al menos un día');
      },
    },
  });
  const message = fieldState.error?.message;

  /** The value is always in the order of the calendar. */
  const choose = (isChosen: (day: string) => boolean) => field.onChange(days.filter(isChosen));
  const isFree = (day: string) => !busyDays.has(day);
  const shortcuts = isSingle
    ? []
    : [
        { label: t('mondayToFriday', 'Lunes a viernes'), isChosen: (day: string) => ![0, 6].includes(getWeekday(day)) },
        { label: t('everyDay', 'Todos'), isChosen: () => true },
        { label: t('noDay', 'Ninguno'), isChosen: () => false },
      ];

  return (
    <fieldset aria-describedby={message ? messageId : undefined} className={styles.days}>
      <legend className="cds--label">
        {t('daysOf', 'Días de {{month}}', { interpolation: { escapeValue: false }, month: formatMonth(month) })}
      </legend>
      {shortcuts.length ? (
        <div className={styles.shortcuts}>
          {shortcuts.map(({ isChosen, label }) => (
            <Button key={label} kind="ghost" onClick={() => choose((day) => isChosen(day) && isFree(day))} size="sm">
              {label}
            </Button>
          ))}
        </div>
      ) : null}
      <div className={classNames(styles.calendar, { [styles.invalid]: message })}>
        {week.map((weekday) => (
          <span aria-hidden="true" className={styles.weekday} key={weekday}>
            {getWeekdayName(weekday, 'narrow')}
          </span>
        ))}
        {days.map((day, index) => {
          const isChosen = field.value.includes(day);
          const taken = shifts.filter(({ date, status }) => date === day && status !== 'suspended');
          const isDisabled = !isChosen && !isFree(day);

          return (
            <label
              className={classNames(styles.day, { [styles.chosen]: isChosen, [styles.disabled]: isDisabled })}
              key={day}
              style={index ? undefined : { gridColumnStart: week.indexOf(getWeekday(day)) + 1 }}
            >
              <input
                aria-label={[formatLongDay(day), ...taken.map(({ kind }) => kinds[kind])].join(', ')}
                checked={isChosen}
                className="cds--visually-hidden"
                disabled={isDisabled}
                onBlur={field.onBlur}
                onChange={({ target }) =>
                  choose((other) => (other === day ? target.checked : !isSingle && field.value.includes(other)))
                }
                ref={index ? undefined : field.ref}
                name={field.name}
                type={isSingle ? 'radio' : 'checkbox'}
              />
              <span aria-hidden="true">{Number(day.slice(-2))}</span>
              <span aria-hidden="true" className={styles.taken}>
                {taken.map(({ kind }) => shiftKinds[kind].code).join(' ')}
              </span>
            </label>
          );
        })}
      </div>
      {message ? (
        <p className={styles.message} id={messageId} role="alert">
          {message}
        </p>
      ) : null}
    </fieldset>
  );
};
