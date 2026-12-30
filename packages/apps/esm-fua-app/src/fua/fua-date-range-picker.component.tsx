import { Select, SelectItem } from '@carbon/react';
import { OpenmrsDateRangePicker, useAppContext } from '@openmrs/esm-framework';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';

import { type DateFilterContext, type FuaDateFilterMode } from '../types';

import styles from './fua-date-range-picker.scss';

/** Which date the list is filtered by, and the range once a date is chosen. */
export const FuaDateRangePicker = ({ id }: { id: string }) => {
  const { t } = useTranslation();

  const { dateRange, setDateRange, dateFilterMode, setDateFilterMode } = useAppContext<DateFilterContext>(
    'fua-date-filter',
  ) ?? {
    dateRange: [dayjs().startOf('day').toDate(), new Date()],
    setDateRange: () => {},
    dateFilterMode: 'none' as FuaDateFilterMode,
    setDateFilterMode: () => {},
  };

  return (
    <>
      <Select
        className={styles.mode}
        id={id}
        labelText={t('date', 'Fecha')}
        size="md"
        value={dateFilterMode}
        onChange={(event) => setDateFilterMode(event.target.value as FuaDateFilterMode)}
      >
        <SelectItem value="none" text={t('noDateFilter', 'Sin filtro de fecha')} />
        <SelectItem value="created" text={t('creationDate', 'Fecha de Creación')} />
        <SelectItem value="updated" text={t('fuaUpdatedAt', 'Fecha de Actualización')} />
        <SelectItem value="both" text={t('bothDates', 'Ambas fechas')} />
      </Select>
      {dateFilterMode === 'none' ? null : (
        <div className={styles.range}>
          <OpenmrsDateRangePicker
            endName="end"
            id={`${id}-range`}
            labelText={t('dateRange', 'Rango de fechas')}
            maxDate={new Date()}
            onChange={(dates) => setDateRange(dates)}
            size="md"
            startName="start"
            value={[dateRange[0], dateRange[1]]}
          />
        </div>
      )}
    </>
  );
};
