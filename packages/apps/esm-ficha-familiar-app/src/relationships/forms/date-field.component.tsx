import { OpenmrsDatePicker } from '@openmrs/esm-framework';
import React from 'react';

interface DateFieldProps {
  id: string;
  invalidText?: string;
  labelText: string;
  maxDate?: Date;
  onChange: (date: Date | undefined) => void;
  value?: Date;
}

/**
 * A date that is written in the order of the person's language (day first in Spanish).
 *
 * A date that is erased is left out: the schemas would read `null` as 1 January 1970.
 */
const DateField: React.FC<DateFieldProps> = ({ id, invalidText, labelText, maxDate, onChange, value }) => (
  <OpenmrsDatePicker
    id={id}
    invalid={Boolean(invalidText)}
    invalidText={invalidText}
    labelText={labelText}
    maxDate={maxDate}
    onChange={(date) => onChange(date ?? undefined)}
    value={value ?? null}
  />
);

export default DateField;
