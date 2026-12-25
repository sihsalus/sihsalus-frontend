import { Select, SelectItem, type SelectProps, TextArea, TextInput, type TextInputProps } from '@carbon/react';
import { isDesktop, OpenmrsDatePicker, useLayoutType } from '@openmrs/esm-framework';
import { useCallback, useId } from 'react';
import {
  type Control,
  type FieldPath,
  type FieldValues,
  type UseControllerProps,
  useController,
} from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import styles from './form-fields.scss';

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

type SelectFieldProps<T extends FieldValues> = FieldProps<T> &
  Pick<SelectProps, 'helperText'> & {
    /** What the field says while nothing is chosen. */
    emptyText?: string;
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
      <SelectItem text={emptyText ?? t('selectOption', 'Select an option')} value="" />
      {options.map((option) => (
        <SelectItem key={option.value} text={option.label} value={option.value} />
      ))}
    </Select>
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
