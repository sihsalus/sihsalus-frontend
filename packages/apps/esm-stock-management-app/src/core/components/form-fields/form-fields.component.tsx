import {
  Checkbox,
  CheckboxGroup,
  RadioButton,
  RadioButtonGroup,
  Select,
  SelectItem,
  type SelectProps,
  TextArea,
  TextInput,
  type TextInputProps,
} from '@carbon/react';
import { isDesktop, OpenmrsDatePicker, useLayoutType } from '@openmrs/esm-framework';
import React, { useCallback, useId } from 'react';
import {
  type Control,
  type FieldPath,
  type FieldValues,
  type UseControllerProps,
  useController,
} from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import styles from './form-fields.scss';

/** As many fields in each row as fit, all of the same width. */
export const FieldGrid: React.FC<{ children: React.ReactNode; size?: 'long' | 'short' }> = ({
  children,
  size = 'long',
}) => <div className={size === 'short' ? styles.shortFields : styles.fields}>{children}</div>;

export const WholeRow: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className={styles.wholeRow}>{children}</div>
);

/** A field and what only makes sense together with it, which keep the same place in the row. */
export const FieldWithDetails: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className={styles.fieldWithDetails}>{children}</div>
);

interface FieldProps<T extends FieldValues> {
  control: Control<T>;
  label: string;
  name: FieldPath<T>;
  rules?: UseControllerProps<T>['rules'];
}

/** What the fields of every form have in common: its value, its message and a size that a finger can press. */
function useField<T extends FieldValues>({ control, name, rules }: Omit<FieldProps<T>, 'label'>) {
  const { field, fieldState } = useController({ control, name, rules });
  const size: 'lg' | 'md' = isDesktop(useLayoutType()) ? 'md' : 'lg';
  return { field, id: useId(), message: fieldState.error?.message, size };
}

type TextFieldProps<T extends FieldValues> = FieldProps<T> &
  Pick<TextInputProps, 'helperText' | 'inputMode' | 'maxLength' | 'warn' | 'warnText'>;

export function TextField<T extends FieldValues>({ control, label, name, rules, ...inputProps }: TextFieldProps<T>) {
  const { field, id, message, size } = useField({ control, name, rules });

  return (
    <TextInput
      {...inputProps}
      autoComplete="off"
      id={id}
      invalid={Boolean(message)}
      invalidText={message}
      labelText={label}
      name={name}
      onBlur={field.onBlur}
      onChange={field.onChange}
      ref={field.ref}
      size={size}
      value={field.value ?? ''}
    />
  );
}

export function TextAreaField<T extends FieldValues>({
  control,
  label,
  maxCount,
  name,
  rules,
}: FieldProps<T> & { maxCount: number }) {
  const { field, id, message } = useField({ control, name, rules });

  return (
    <TextArea
      className={styles.textArea}
      enableCounter
      id={id}
      invalid={Boolean(message)}
      invalidText={message}
      labelText={label}
      maxCount={maxCount}
      name={name}
      onBlur={field.onBlur}
      onChange={field.onChange}
      ref={field.ref}
      rows={2}
      value={field.value ?? ''}
    />
  );
}

export interface FieldOption {
  label: string;
  value: string;
}

/** What is already saved must be seen in its list, even if it can no longer be chosen. */
export const withCurrent = (options: Array<FieldOption>, label: string, value?: string | null) =>
  value && !options.some((option) => option.value === value) ? [...options, { label, value }] : options;

type SelectFieldProps<T extends FieldValues> = FieldProps<T> &
  Pick<SelectProps, 'helperText'> & {
    /** What the field says while nothing is chosen. It is null when something is always chosen. */
    emptyText?: string | null;
    onValueChange?: (value: string) => void;
    options: Array<FieldOption>;
  };

export function SelectField<T extends FieldValues>({
  control,
  emptyText,
  helperText,
  label,
  name,
  onValueChange,
  options,
  rules,
}: SelectFieldProps<T>) {
  const { t } = useTranslation();
  const { field, id, message, size } = useField({ control, name, rules });

  return (
    <Select
      helperText={helperText}
      id={id}
      invalid={Boolean(message)}
      invalidText={message}
      labelText={label}
      name={name}
      onBlur={field.onBlur}
      onChange={(event) => {
        field.onChange(event);
        onValueChange?.(event.target.value);
      }}
      ref={field.ref}
      size={size}
      value={field.value ?? ''}
    >
      {emptyText === null ? null : <SelectItem text={emptyText ?? t('selectOption', 'Select an option')} value="" />}
      {options.map((option) => (
        <SelectItem key={option.value} text={option.label} value={option.value} />
      ))}
    </Select>
  );
}

type ChoiceFieldProps<T extends FieldValues> = FieldProps<T> & {
  helperText?: string;
  onValueChange?: (value: string) => void;
  options: Array<FieldOption>;
};

/** One of a few options, all in sight. */
export function ChoiceField<T extends FieldValues>({
  control,
  helperText,
  label,
  name,
  onValueChange,
  options,
  rules,
}: ChoiceFieldProps<T>) {
  const { field, id, message } = useField({ control, name, rules });

  return (
    <RadioButtonGroup
      className={styles.choices}
      helperText={helperText}
      invalid={Boolean(message)}
      invalidText={message}
      legendText={label}
      name={id}
      onChange={(value) => {
        field.onChange(value);
        onValueChange?.(String(value));
      }}
      orientation="vertical"
      valueSelected={field.value ?? ''}
    >
      {options.map((option, index) => (
        <RadioButton
          key={option.value}
          labelText={option.label}
          ref={index ? undefined : field.ref}
          value={option.value}
        />
      ))}
    </RadioButtonGroup>
  );
}

export function CheckboxField<T extends FieldValues>({
  control,
  helperText,
  label,
  name,
}: Omit<FieldProps<T>, 'rules'> & { helperText?: string }) {
  const { field, id } = useField({ control, name });

  return (
    <Checkbox
      checked={Boolean(field.value)}
      className={styles.checkbox}
      helperText={helperText}
      id={id}
      labelText={label}
      onBlur={field.onBlur}
      onChange={(_event, { checked }) => field.onChange(checked)}
      ref={field.ref}
    />
  );
}

type CheckboxListFieldProps<T extends FieldValues> = FieldProps<T> & {
  /** The box that chooses or clears every option at once. */
  allText?: string;
  options: Array<FieldOption>;
  /** What goes under an option while it is chosen. */
  renderDetails?: (option: FieldOption) => React.ReactNode;
};

/** Several of a few options, all in sight. Its value is the list of the chosen ones, in the order of the options. */
export function CheckboxListField<T extends FieldValues>({
  allText,
  control,
  label,
  name,
  options,
  renderDetails,
  rules,
}: CheckboxListFieldProps<T>) {
  const { field, id, message } = useField({ control, name, rules });
  const chosen: Array<string> = field.value ?? [];
  const values = options.map(({ value }) => value);
  const hasAll = values.length > 0 && values.every((value) => chosen.includes(value));

  return (
    <CheckboxGroup
      className={renderDetails ? styles.checkboxList : styles.checkboxGrid}
      invalid={Boolean(message)}
      invalidText={message}
      legendText={label}
    >
      {allText ? (
        <div className={styles.wholeRow}>
          <Checkbox
            checked={hasAll}
            className={styles.checkbox}
            id={`${id}-all`}
            indeterminate={!hasAll && chosen.length > 0}
            labelText={allText}
            onChange={(_event, { checked }) => field.onChange(checked ? values : [])}
            ref={field.ref}
          />
        </div>
      ) : null}
      {options.map((option, index) => {
        const isChosen = chosen.includes(option.value);

        return (
          <div key={option.value}>
            <Checkbox
              checked={isChosen}
              className={styles.checkbox}
              id={`${id}-${option.value}`}
              labelText={option.label}
              onBlur={field.onBlur}
              onChange={(_event, { checked }) =>
                field.onChange(values.filter((value) => (value === option.value ? checked : chosen.includes(value))))
              }
              ref={allText || index ? undefined : field.ref}
            />
            {isChosen && renderDetails ? <div className={styles.details}>{renderDetails(option)}</div> : null}
          </div>
        );
      })}
    </CheckboxGroup>
  );
}

type DateFieldProps<T extends FieldValues> = FieldProps<T> & { maxDate?: Date; minDate?: Date };

export function DateField<T extends FieldValues>({ control, label, maxDate, minDate, name, rules }: DateFieldProps<T>) {
  const { field, id, message, size } = useField({ control, name, rules });
  const { ref } = field;
  // A date is typed in three parts, and the group that holds them cannot be focused.
  const focusRef = useCallback(
    (element: HTMLElement | null) =>
      ref(
        element && {
          focus: () => (element.querySelector<HTMLElement>('[data-type]:not([data-readonly])') ?? element).focus(),
        },
      ),
    [ref],
  );

  return (
    <OpenmrsDatePicker
      className={styles.date}
      id={id}
      invalid={Boolean(message)}
      invalidText={message}
      labelText={label}
      maxDate={maxDate}
      minDate={minDate}
      onBlur={field.onBlur}
      onChange={field.onChange}
      ref={focusRef}
      size={size}
      value={field.value ?? null}
    />
  );
}
