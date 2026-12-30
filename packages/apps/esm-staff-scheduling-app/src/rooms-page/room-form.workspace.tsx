import {
  getCoreTranslation,
  getUserFacingErrorMessage,
  showSnackbar,
  type Workspace2DefinitionProps,
} from '@openmrs/esm-framework';
import {
  CheckboxField,
  CheckboxListField,
  DateField,
  FieldGrid,
  FormLayout,
  type FormNotice,
  FormPanel,
  RemovalSection,
  SaveButtons,
  SelectField,
  withCurrent,
} from '@openmrs/esm-patient-common-lib';
import React, { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { fromDay, getWeekdayName, toDay, week } from '../dates';
import { type RoomHours } from '../roster';
import { createId, removeRoom, saveRoom, usePlaces, useRooms } from '../roster.resource';
import { TimeField } from '../time-field.component';

export interface RoomFormProps {
  /** The hours to change. Without it, the form adds new ones. */
  roomId?: string;
}

interface RoomFormValues {
  active: boolean;
  days: Array<string>;
  endTime: string;
  from: Date | null;
  place: string;
  startTime: string;
  until: Date | null;
}

/** The name of a day at the start of a line, where Spanish also writes it with a capital letter. */
function getDayLabel(weekday: number) {
  const name = getWeekdayName(weekday, 'long');
  return name.charAt(0).toUpperCase() + name.slice(1);
}

interface RoomEditorProps extends Pick<Workspace2DefinitionProps, 'closeWorkspace'> {
  onDirtyChange: (isDirty: boolean) => void;
  places: Array<{ display: string; uuid: string }>;
  refresh: () => void;
  room?: RoomHours;
}

const RoomEditor: React.FC<RoomEditorProps> = ({ closeWorkspace, onDirtyChange, places, refresh, room }) => {
  const { t } = useTranslation();
  const [notice, setNotice] = useState<FormNotice | null>(null);
  const {
    control,
    formState: { isDirty, isSubmitting },
    handleSubmit,
  } = useForm<RoomFormValues>({
    defaultValues: {
      active: room?.active ?? true,
      days: (room?.daysOfWeek ?? [1, 2, 3, 4, 5]).map(String),
      endTime: room?.endTime ?? '',
      from: room?.validFrom ? fromDay(room.validFrom) : null,
      place: room?.locationUuid ?? '',
      startTime: room?.startTime ?? '',
      until: room?.validUntil ? fromDay(room.validUntil) : null,
    },
  });
  const required = { required: getCoreTranslation('required') };

  useEffect(() => onDirtyChange(isDirty), [isDirty, onDirtyChange]);

  const finish = (title: string, name: string) => {
    refresh();
    showSnackbar({ kind: 'success', subtitle: name, title });
    closeWorkspace({ discardUnsavedChanges: true });
  };

  const save = async ({ active, days, endTime, from, place, startTime, until }: RoomFormValues) => {
    setNotice(null);
    const locationName = places.find(({ uuid }) => uuid === place)?.display ?? room?.locationName ?? '';
    try {
      await saveRoom({
        id: room?.id ?? createId(),
        active,
        daysOfWeek: days.map(Number),
        endTime,
        locationName,
        locationUuid: place,
        startTime,
        ...(from ? { validFrom: toDay(from) } : {}),
        ...(until ? { validUntil: toDay(until) } : {}),
      });
    } catch (refusal) {
      setNotice({
        reason: getUserFacingErrorMessage(refusal, getCoreTranslation('tryAgain')),
        title: t('roomNotSaved', 'No se pudo guardar el horario'),
      });
      return;
    }
    finish(t('roomSaved', 'Horario guardado'), locationName);
  };

  const removeThisRoom = async () => {
    await removeRoom(room.id);
    finish(t('roomRemoved', 'Horario eliminado'), room.locationName);
  };

  return (
    <FormLayout
      buttons={<SaveButtons isSaving={isSubmitting} onCancel={() => closeWorkspace()} />}
      notice={notice}
      onSubmit={handleSubmit(save)}
    >
      <SelectField
        control={control}
        label={t('room', 'Ambiente')}
        name="place"
        options={withCurrent(
          places.map(({ display, uuid }) => ({ label: display, value: uuid })),
          room?.locationName,
          room?.locationUuid,
        )}
        rules={required}
      />
      <CheckboxListField
        allText={t('everyDay', 'Todos')}
        control={control}
        label={t('days', 'Días')}
        name="days"
        options={week.map((weekday) => ({ label: getDayLabel(weekday), value: String(weekday) }))}
        rules={{
          validate: (days: Array<string>) => days.length > 0 || t('chooseDays', 'Elija al menos un día'),
        }}
      />
      <FieldGrid size="short">
        <TimeField control={control} label={t('opens', 'Abre')} name="startTime" rules={required} />
        <TimeField
          control={control}
          helperText={t('allDayHint', 'Para las 24 horas, repita la hora en que abre.')}
          label={t('closes', 'Cierra')}
          name="endTime"
          rules={required}
        />
      </FieldGrid>
      <FieldGrid>
        <DateField control={control} label={t('fromOptional', 'Desde (opcional)')} name="from" />
        <DateField
          control={control}
          label={t('untilOptional', 'Hasta (opcional)')}
          name="until"
          rules={{
            validate: (until: Date | null, { from }: RoomFormValues) =>
              !from || !until || until >= from || t('untilBeforeFrom', 'No puede ser antes de la fecha inicial'),
          }}
        />
      </FieldGrid>
      <CheckboxField control={control} label={t('available', 'Disponible')} name="active" />
      {room ? (
        <RemovalSection
          explanation={t('removeRoomExplanation', 'Los turnos de este ambiente no cambian.')}
          modal="staff-scheduling-removal-modal"
          onRemove={removeThisRoom}
          title={t('removeRoomOf', '¿Eliminar el horario de {{name}}?', {
            interpolation: { escapeValue: false },
            name: room.locationName,
          })}
        >
          {t('removeRoomHours', 'Eliminar horario')}
        </RemovalSection>
      ) : null}
    </FormLayout>
  );
};

/** Adds the hours of a room, or changes them. */
const RoomForm: React.FC<Workspace2DefinitionProps<RoomFormProps>> = ({ closeWorkspace, workspaceProps }) => {
  const { t } = useTranslation();
  const { roomId } = workspaceProps ?? {};
  const { data: rooms, error: roomsFailure, refresh } = useRooms();
  const { data: places, error: placesFailure } = usePlaces();
  const room = rooms?.find(({ id }) => id === roomId);

  return (
    <FormPanel
      closeWorkspace={closeWorkspace}
      error={roomsFailure ?? placesFailure}
      isGone={Boolean(roomId && rooms && !room)}
      isLoading={!rooms || !places}
      title={roomId ? t('editRoomHours', 'Editar horario') : t('addRoomHours', 'Agregar horario')}
    >
      {(onDirtyChange) => (
        <RoomEditor
          closeWorkspace={closeWorkspace}
          onDirtyChange={onDirtyChange}
          places={places ?? []}
          refresh={refresh}
          room={room}
        />
      )}
    </FormPanel>
  );
};

export default RoomForm;
