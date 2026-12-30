import { TextInput } from '@carbon/react';
import { isDesktop, useLayoutType } from '@openmrs/esm-framework';
import { useId } from 'react';
import {
  type Control,
  type FieldPath,
  type FieldValues,
  type UseControllerProps,
  useController,
} from 'react-hook-form';

interface TimeFieldProps<T extends FieldValues> {
  control: Control<T>;
  helperText?: string;
  label: string;
  name: FieldPath<T>;
  rules?: UseControllerProps<T>['rules'];
}

/** An hour of the day, with the field that each device has for it. */
export function TimeField<T extends FieldValues>({ control, helperText, label, name, rules }: TimeFieldProps<T>) {
  const { field, fieldState } = useController({ control, name, rules });

  return (
    <TextInput
      {...field}
      helperText={helperText}
      id={useId()}
      invalid={Boolean(fieldState.error)}
      invalidText={fieldState.error?.message}
      labelText={label}
      size={isDesktop(useLayoutType()) ? 'md' : 'lg'}
      type="time"
    />
  );
}
