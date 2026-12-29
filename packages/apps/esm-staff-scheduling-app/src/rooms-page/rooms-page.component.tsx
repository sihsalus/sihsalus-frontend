import { Tag } from '@carbon/react';
import { formatDate, launchWorkspace2 } from '@openmrs/esm-framework';
import { ListPage, matchesSearch, useLocalPages } from '@openmrs/esm-patient-common-lib';
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DamagedNotice } from '../damaged-notice.component';
import { fromDay, getWeekdayName, week } from '../dates';
import { AddButton, EditableName } from '../edit-access.component';
import { type RoomHours } from '../roster';
import { useRooms } from '../roster.resource';
import { type RoomFormProps } from './room-form.workspace';

const openRoomForm = (props: RoomFormProps) => launchWorkspace2('room-form', props);

/** When each room can be used, to know whether a shift fits in it. */
const RoomsPage: React.FC = () => {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const { data: rooms, error, isLoading, refresh } = useRooms();
  const rows = useMemo(
    () =>
      rooms
        ?.filter(({ locationName }) => matchesSearch(locationName, search))
        .map((room) => ({ ...room, uuid: room.id }))
        .sort(
          (first, second) =>
            first.locationName.localeCompare(second.locationName, undefined, { numeric: true }) ||
            first.startTime.localeCompare(second.startTime),
        ),
    [rooms, search],
  );
  const pages = useLocalPages(rows, search);

  const describeDays = ({ daysOfWeek }: RoomHours) =>
    daysOfWeek.length === week.length
      ? t('everyDay', 'Todos')
      : week
          .filter((weekday) => daysOfWeek.includes(weekday))
          .map((weekday) => getWeekdayName(weekday, 'short'))
          .join(', ');

  const describeDates = ({ validFrom, validUntil }: RoomHours) => {
    const [from, until] = [validFrom, validUntil].map(
      (day) => day && formatDate(fromDay(day), { noToday: true, time: false }),
    );
    if (from && until) {
      return t('fromUntil', 'Del {{from}} al {{until}}', { from, until });
    }
    if (from) {
      return t('fromDay', 'Desde el {{from}}', { from });
    }
    return until ? t('untilDay', 'Hasta el {{until}}', { until }) : t('always', 'Siempre');
  };

  return (
    <ListPage
      {...pages}
      actions={<AddButton onClick={() => openRoomForm({})}>{t('addRoomHours', 'Agregar horario')}</AddButton>}
      columns={[
        {
          header: t('room', 'Ambiente'),
          key: 'room',
          render: ({ id, locationName }) => (
            <EditableName onClick={() => openRoomForm({ roomId: id })}>{locationName}</EditableName>
          ),
        },
        { header: t('days', 'Días'), key: 'days', render: (room) => describeDays(room) },
        {
          header: t('schedule', 'Horario'),
          key: 'schedule',
          render: ({ endTime, startTime }) =>
            startTime === endTime ? t('allDay', 'Las 24 horas') : `${startTime} - ${endTime}`,
          text: 'short',
        },
        { header: t('validity', 'Vigencia'), key: 'validity', render: (room) => describeDates(room) },
        {
          header: t('status', 'Estado'),
          key: 'status',
          render: ({ active }) => (
            <Tag size="sm" type={active ? 'green' : 'gray'}>
              {active ? t('available', 'Disponible') : t('notAvailable', 'No disponible')}
            </Tag>
          ),
        },
      ]}
      description={t(
        'roomsDescription',
        'Horario en que atiende cada ambiente. Un turno fuera de ese horario muestra un aviso.',
      )}
      emptyText={t('noRooms', 'Aún no hay horarios de ambientes.')}
      error={error}
      isFiltered={Boolean(search)}
      isLoading={isLoading}
      notice={<DamagedNotice answer={error} />}
      onClear={() => setSearch('')}
      onRefresh={refresh}
      search={{ label: t('searchRoom', 'Buscar ambiente'), onChange: setSearch, value: search }}
      title={t('rooms', 'Ambientes')}
    />
  );
};

export default RoomsPage;
