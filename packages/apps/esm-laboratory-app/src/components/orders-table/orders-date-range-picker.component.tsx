import { OpenmrsDateRangePicker } from '@openmrs/esm-framework';
import { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDateFilter } from '../../laboratory-date-filter';
import styles from './orders-date-range-picker.scss';

const firstDate = new Date(2000, 0, 1);

export const OrdersDateRangePicker = () => {
  const { t } = useTranslation();
  const id = useId();
  const { dateRange, setDateRange } = useDateFilter();
  const [typedRange, setTypedRange] = useState<[Date | null, Date | null]>(dateRange);

  useEffect(() => setTypedRange(dateRange), [dateRange]);

  const handleChange = (range: [Date | null, Date | null]) => {
    const [start, end] = range;
    setTypedRange(range);
    // A date being typed can be empty or fall centuries back (year 2, 20, 202), and the list would read every order.
    if (start && end && start >= firstDate && start <= end) {
      setDateRange([start, end]);
    }
  };

  return (
    <div className={styles.datePickerWrapper}>
      <OpenmrsDateRangePicker
        data-testid="ordersDateRangePicker"
        endName="end"
        id={id}
        labelText={t('orderDateRange', 'Order date')}
        maxDate={new Date()}
        minDate={firstDate}
        onChange={handleChange}
        startName="start"
        value={typedRange}
      />
    </div>
  );
};
