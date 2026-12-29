import { ListFilter, ListPage, matchesSearch, RowNote, useLocalPages } from '@openmrs/esm-patient-common-lib';
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DamagedNotice } from '../damaged-notice.component';
import { formatDay } from '../dates';
import { MonthSwitcher } from '../month/month-switcher.component';
import { useMonth } from '../month/use-month';
import { countPlaces, getSlots, sortByStart } from '../roster';
import { useMonthShifts } from '../roster.resource';
import styles from './slots-page.scss';

/** The appointments that the published shifts of a month can offer. */
const SlotsPage: React.FC = () => {
  const { t } = useTranslation();
  const [month, setMonth] = useMonth();
  const [search, setSearch] = useState('');
  const [chosenService, setChosenService] = useState('');
  const { data: shifts, error, isLoading, refresh } = useMonthShifts(month);

  const offered = useMemo(
    () =>
      shifts &&
      sortByStart(shifts.filter(({ serviceUuid, status }) => serviceUuid && status === 'published')).map((shift) => ({
        ...shift,
        uuid: shift.id,
      })),
    [shifts],
  );
  const services = Array.from(new Map((offered ?? []).map((shift) => [shift.serviceUuid, shift.serviceName])))
    .map(([value, label]) => ({ label, value }))
    .sort((first, second) => first.label.localeCompare(second.label));
  const service = services.find(({ value }) => value === chosenService)?.value ?? '';
  const rows = offered?.filter(
    ({ locationName, providerName, serviceName, serviceUuid }) =>
      (!service || serviceUuid === service) &&
      matchesSearch([providerName, serviceName, locationName].join(' '), search),
  );
  const pages = useLocalPages(rows, [month, search, service].join('|'));
  const total = rows?.reduce((sum, shift) => sum + countPlaces(shift), 0);

  return (
    <ListPage
      {...pages}
      actions={<MonthSwitcher month={month} onChange={setMonth} />}
      columns={[
        {
          header: t('date', 'Fecha'),
          key: 'date',
          render: ({ date, endTime, startTime }) => (
            <>
              {formatDay(date)}
              <RowNote>{`${startTime} - ${endTime}`}</RowNote>
            </>
          ),
          text: 'short',
        },
        { header: t('slots', 'Cupos'), key: 'slots', render: (shift) => countPlaces(shift) },
        { header: t('professional', 'Profesional'), key: 'professional', render: ({ providerName }) => providerName },
        {
          header: t('service', 'Servicio'),
          key: 'service',
          render: ({ locationName, serviceName }) => (
            <>
              {serviceName}
              <RowNote>{locationName}</RowNote>
            </>
          ),
        },
      ]}
      description={
        total
          ? t('offeredSlots', 'Cupos de los turnos publicados: {{count}}. Citas todavía no los usa.', { count: total })
          : undefined
      }
      details={{
        getName: ({ date, providerName }) => `${formatDay(date)}, ${providerName}`,
        render: (shift) => (
          <>
            <ul className={styles.times}>
              {getSlots(shift).map((time) => (
                <li key={time}>{time}</li>
              ))}
            </ul>
            {shift.capacityPerSlot > 1 ? (
              <RowNote>
                {t('patientsInEach', 'Pacientes en cada cupo: {{count}}', { count: shift.capacityPerSlot })}
              </RowNote>
            ) : null}
          </>
        ),
      }}
      emptyText={t('noSlots', 'Ningún turno publicado de este mes ofrece cupos.')}
      error={error}
      filters={
        services.length ? (
          <ListFilter label={t('service', 'Servicio')} onChange={setChosenService} options={services} value={service} />
        ) : null
      }
      isFiltered={Boolean(search || service)}
      isLoading={isLoading}
      notice={<DamagedNotice answer={error} />}
      onClear={() => {
        setSearch('');
        setChosenService('');
      }}
      onRefresh={refresh}
      search={{
        label: t('searchSlots', 'Buscar por profesional, servicio o ambiente'),
        onChange: setSearch,
        value: search,
      }}
      title={t('slots', 'Cupos')}
    />
  );
};

export default SlotsPage;
