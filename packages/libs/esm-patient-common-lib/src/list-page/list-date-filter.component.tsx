import { isDesktop, OpenmrsDateRangePicker, useLayoutType } from '@openmrs/esm-framework';
import React, { type ComponentProps, useState } from 'react';
import styles from './list-page.scss';

const firstDate = new Date(2000, 0, 1);

interface ListDateFilterProps {
  label: string;
  /** Gets the first and the last day, or nothing when the field is empty. */
  onChange: (days: [Date, Date] | null) => void;
}

/** Leaves in the list only the rows between two days. */
export const ListDateFilter: React.FC<ListDateFilterProps> = ({ label, onChange }) => {
  const [typedDays, setTypedDays] = useState<ComponentProps<typeof OpenmrsDateRangePicker>['value']>([null, null]);

  return (
    <OpenmrsDateRangePicker
      className={styles.dates}
      endName="end"
      labelText={label}
      minDate={firstDate}
      onChange={([start, end]) => {
        setTypedDays([start, end]);
        if (!start && !end) {
          onChange(null);
        } else if (start && end && start >= firstDate && start <= end) {
          // While somebody types a year, it can still be 2, 20 or 202.
          onChange([start, end]);
        }
      }}
      size={isDesktop(useLayoutType()) ? 'md' : 'lg'}
      startName="start"
      value={typedDays}
    />
  );
};
