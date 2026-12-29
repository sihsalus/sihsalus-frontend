import { OpenmrsDatePicker } from '@openmrs/esm-framework';
import React from 'react';
import { useTranslation } from 'react-i18next';

interface CronDatePickerProps {
  value: Date | null | undefined;
  onChange: (date: Date | null) => void;
}

const CronDatePicker: React.FC<CronDatePickerProps> = ({ value, onChange }) => {
  const { t } = useTranslation();

  return (
    <OpenmrsDatePicker
      id="cronDatePicker"
      invalid={!value}
      invalidText={t('dateRequired', 'Required')}
      labelText={t('date', 'Date')}
      onChange={(date) => onChange(date ?? null)}
      value={value ?? null}
    />
  );
};

export default CronDatePicker;
