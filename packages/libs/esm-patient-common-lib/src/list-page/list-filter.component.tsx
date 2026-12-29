import { Select, SelectItem } from '@carbon/react';
import { getCoreTranslation, isDesktop, useLayoutType } from '@openmrs/esm-framework';
import React, { useId } from 'react';
import styles from './list-page.scss';

interface ListFilterProps {
  label: string;
  onChange: (value: string) => void;
  options: Array<{ label: string; value: string }>;
  value: string;
}

/** Leaves in the list only the rows with the chosen option. */
export const ListFilter: React.FC<ListFilterProps> = ({ label, onChange, options, value }) => (
  <Select
    className={styles.filter}
    id={useId()}
    labelText={label}
    onChange={(event) => onChange(event.target.value)}
    size={isDesktop(useLayoutType()) ? 'md' : 'lg'}
    value={value}
  >
    <SelectItem text={getCoreTranslation('any')} value="" />
    {options.map((option) => (
      <SelectItem key={option.value} text={option.label} value={option.value} />
    ))}
  </Select>
);
