import { ChoiceField, SelectField } from '@openmrs/esm-patient-common-lib';
import { type Control, type FieldPath, type FieldValues, type UseControllerProps } from 'react-hook-form';

// More options than these are too many to have them all in sight.
const optionsInSight = 15;

interface OptionFieldProps<T extends FieldValues> {
  control: Control<T>;
  helperText?: string;
  label: string;
  name: FieldPath<T>;
  options: Array<{ label: string; value: string }>;
  rules?: UseControllerProps<T>['rules'];
}

/** One of several beds or wards: all in sight, unless there are too many. */
export function OptionField<T extends FieldValues>(props: OptionFieldProps<T>) {
  return props.options.length > optionsInSight ? <SelectField {...props} /> : <ChoiceField {...props} />;
}
