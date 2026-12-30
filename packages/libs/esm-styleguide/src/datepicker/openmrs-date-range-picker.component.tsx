import { type Calendar, type DateValue } from '@internationalized/date';
import classNames from 'classnames';
import { forwardRef, useId, useMemo } from 'react';
import {
  Button,
  DateInput,
  type DateRange,
  DateRangePicker,
  type DateRangePickerProps,
  FieldError,
  Group,
  Label,
  Provider,
} from 'react-aria-components';
import { CalendarPopover } from './calendar-popover.component';
import { DatePickerIcon } from './date-picker-icon.component';
import { DateSegment } from './date-segment.component';
import styles from './datepicker.module.scss';
import { DEFAULT_MIN_DATE_FLOOR } from './defaults';
import { OpenmrsIntlLocaleContext, useDatepickerContext } from './hooks';
import { I18nWrapper } from './i18n-wrapper.component';
import { type DateInputValue, type DatePickerBaseProps } from './types';
import { dateToInternationalizedDate, internationalizedDateToDate } from './utils';

/** Properties for the OpenmrsDateRangePicker */
export interface OpenmrsDateRangePickerProps
  extends Omit<DateRangePickerProps<DateValue>, 'className' | 'onChange' | 'defaultValue' | 'value'>,
    DatePickerBaseProps {
  /** The default value (uncontrolled) */
  defaultValue?: [DateInputValue, DateInputValue];
  /** Handler that is called when the value changes. */
  onChange?: (value: [Date | null | undefined, Date | null | undefined]) => void;
  /** Handler that is called when the value changes. Note that this provides types from @internationalized/date. */
  onChangeRaw?: (value: DateRange | null) => void;
  /** Specifies the size of the input. Currently supports either `sm`, `md`, or `lg` as an option */
  size?: 'sm' | 'md' | 'lg';
  /** The value (controlled) */
  value?: [DateInputValue, DateInputValue];
}

/**
 * The range as React Aria needs it. An empty one has to be `null`: with an object without dates, the picker forgets
 * the first date as soon as it is complete, because the second one is still missing.
 */
function toDateRange(
  range: [DateInputValue, DateInputValue] | undefined,
  calendar: Calendar | undefined,
): DateRange | null | undefined {
  if (!range) {
    return undefined;
  }
  const start = dateToInternationalizedDate(range[0], calendar, false);
  const end = dateToInternationalizedDate(range[1], calendar, false);
  return start || end ? { start: start!, end: end! } : null;
}

/**
 * A date range picker to enter or select a date and time range. Based on React Aria, but styled to look like Carbon.
 */
export const OpenmrsDateRangePicker = /*#__PURE__*/ forwardRef<HTMLDivElement, OpenmrsDateRangePickerProps>(
  function OpenmrsDateRangePicker(
    {
      className,
      defaultValue: rawDefaultValue,
      invalid,
      invalidText,
      isDisabled,
      isInvalid: isInvalidRaw,
      label,
      labelText,
      light,
      maxDate: rawMaxDate,
      minDate: rawMinDate,
      onChange,
      onChangeRaw,
      size = 'md',
      value: rawValue,
      ...dateRangePickerProps
    },
    ref,
  ) {
    const { calendar, intlLocale, today_ } = useDatepickerContext();

    const id = useId();
    const hasVisibleLabel = !!(labelText ?? label);

    // Warn in development if no accessible label is provided
    if (process.env.NODE_ENV !== 'production') {
      if (!hasVisibleLabel && !dateRangePickerProps['aria-label'] && !dateRangePickerProps['aria-labelledby']) {
        console.warn(
          'OpenmrsDateRangePicker: You must provide either a visible label (labelText/label) or an aria-label for accessibility.',
        );
      }
    }

    const value = useMemo(() => toDateRange(rawValue, calendar), [rawValue, calendar]);
    const defaultValue = useMemo(() => toDateRange(rawDefaultValue, calendar), [rawDefaultValue, calendar]);

    const minDate = useMemo(
      () => dateToInternationalizedDate(rawMinDate ?? DEFAULT_MIN_DATE_FLOOR, calendar, true),
      [rawMinDate, calendar],
    );
    const maxDate = useMemo(() => dateToInternationalizedDate(rawMaxDate, calendar, true), [rawMaxDate, calendar]);
    const isInvalid = useMemo(() => invalid || isInvalidRaw, [invalid, isInvalidRaw]);

    const innerOnChange = useMemo(() => {
      if (onChangeRaw && onChange) {
        console.error(
          'An OpenmrsDateRangePicker component was created with both onChange and onChangeRaw handlers defined. Only onChangeRaw will be used.',
        );
      }

      return (
        onChangeRaw ??
        ((range: DateValue | null) => {
          if (range) {
            const typedRange = range as unknown as DateRange;
            onChange?.([internationalizedDateToDate(typedRange.start), internationalizedDateToDate(typedRange.end)]);
          } else {
            onChange?.([null, null]);
          }
        })
      );
    }, [onChangeRaw, onChange]);

    return (
      <I18nWrapper locale={intlLocale.toString()}>
        <div className={classNames('cds--form-item', className)}>
          <Provider values={[[OpenmrsIntlLocaleContext, intlLocale]]}>
            <DateRangePicker
              id={hasVisibleLabel ? id : undefined}
              className={classNames('cds--date-picker', {
                'cds--date-picker--light': light,
                'cds--date-picker--disabled': isDisabled,
              })}
              isInvalid={isInvalid}
              shouldForceLeadingZeros={intlLocale.language === 'en' ? true : undefined}
              maxValue={maxDate}
              minValue={minDate}
              value={value}
              defaultValue={defaultValue}
              ref={ref}
              isDisabled={isDisabled}
              {...dateRangePickerProps}
              onChange={innerOnChange as DateRangePickerProps<DateValue>['onChange']}
            >
              <div className="cds--date-picker-container">
                {hasVisibleLabel && (
                  <Label className={classNames('cds--label', { 'cds--label--disabled': isDisabled })} htmlFor={id}>
                    {labelText ?? label}
                  </Label>
                )}

                <Group className={styles.inputGroup}>
                  <div
                    className={classNames(styles.inputsWrapper, {
                      [styles.inputsWrapperSm]: size === 'sm',
                      [styles.inputsWrapperMd]: size === 'md' || !size || size.length === 0,
                      [styles.inputsWrapperLg]: size === 'lg',
                    })}
                  >
                    <DateInput
                      className={classNames(
                        'cds--date-picker-input__wrapper',
                        styles.startInput,
                        styles.dateInputWrapper,
                      )}
                      slot="start"
                    >
                      {(segment) => <DateSegment className={styles.inputSegment} segment={segment} />}
                    </DateInput>
                    <div className={styles.separator}>
                      <span aria-hidden="true" data-readonly>
                        –
                      </span>
                    </div>
                    <DateInput
                      className={classNames(
                        'cds--date-picker-input__wrapper',
                        styles.endInput,
                        styles.dateInputWrapper,
                      )}
                      slot="end"
                    >
                      {(segment) => <DateSegment className={styles.inputSegment} segment={segment} />}
                    </DateInput>
                  </div>
                  <Button
                    className={classNames(styles.flatButton, {
                      [styles.flatButtonSm]: size === 'sm',
                      [styles.flatButtonMd]: size === 'md' || !size || size.length === 0,
                      [styles.flatButtonLg]: size === 'lg',
                    })}
                  >
                    <DatePickerIcon />
                  </Button>
                </Group>
                <FieldError className={styles.invalidText}>{invalidText}</FieldError>
                <CalendarPopover variant="range" today_={today_} minDate={minDate} maxDate={maxDate} />
              </div>
            </DateRangePicker>
          </Provider>
        </div>
      </I18nWrapper>
    );
  },
);
