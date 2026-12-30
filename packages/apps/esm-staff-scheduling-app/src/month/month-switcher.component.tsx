import { IconButton } from '@carbon/react';
import { ChevronLeft, ChevronRight } from '@carbon/react/icons';
import { isDesktop, useLayoutType } from '@openmrs/esm-framework';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { addMonths, formatMonth } from '../dates';
import styles from './month-switcher.scss';

interface MonthSwitcherProps {
  month: string;
  onChange: (month: string) => void;
}

/** The month in sight, between the previous one and the next one. */
export const MonthSwitcher: React.FC<MonthSwitcherProps> = ({ month, onChange }) => {
  const { t } = useTranslation();
  const size = isDesktop(useLayoutType()) ? 'md' : 'lg';

  return (
    <div aria-label={t('month', 'Mes')} className={styles.months} role="group">
      <IconButton
        kind="ghost"
        label={t('previousMonth', 'Mes anterior')}
        onClick={() => onChange(addMonths(month, -1))}
        size={size}
      >
        <ChevronLeft />
      </IconButton>
      <span aria-live="polite" className={styles.month}>
        {formatMonth(month)}
      </span>
      <IconButton
        kind="ghost"
        label={t('nextMonth', 'Mes siguiente')}
        onClick={() => onChange(addMonths(month, 1))}
        size={size}
      >
        <ChevronRight />
      </IconButton>
    </div>
  );
};
