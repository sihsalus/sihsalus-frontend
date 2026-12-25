import { Select, SelectItem } from '@carbon/react';
import { isDesktop, useLayoutType } from '@openmrs/esm-framework';
import React, { useId } from 'react';
import { useTranslation } from 'react-i18next';
import styles from './list-page.scss';

interface ListFilterProps {
  label: string;
  onChange: (value: string) => void;
  options: Array<{ label: string; value: string }>;
  value: string;
}

export const ListFilter: React.FC<ListFilterProps> = ({ label, onChange, options, value }) => {
  const { t } = useTranslation();

  return (
    <Select
      className={styles.filter}
      id={useId()}
      labelText={label}
      onChange={(event) => onChange(event.target.value)}
      size={isDesktop(useLayoutType()) ? 'md' : 'lg'}
      value={value}
    >
      <SelectItem text={t('any', 'Any')} value="" />
      {options.map((option) => (
        <SelectItem key={option.value} text={option.label} value={option.value} />
      ))}
    </Select>
  );
};
