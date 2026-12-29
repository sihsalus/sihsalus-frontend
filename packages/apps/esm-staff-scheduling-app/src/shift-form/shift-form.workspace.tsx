import {
  getCoreTranslation,
  getUserFacingErrorMessage,
  showSnackbar,
  type Workspace2DefinitionProps,
} from '@openmrs/esm-framework';
import {
  ChoiceField,
  FieldGrid,
  FormButton,
  FormLayout,
  type FormNotice,
  FormPanel,
  FormSection,
  type PickerOption,
  RemovalSection,
  SelectField,
  TextAreaField,
  TextField,
  WholeRow,
  withCurrent,
} from '@openmrs/esm-patient-common-lib';
import React, { useEffect, useMemo, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { addMonths, formatDay, getDaysOfMonth } from '../dates';
import {
  countPlaces,
  getHours,
  monthlyHours,
  overlap,
  type RoomHours,
  reviewMonth,
  type Shift,
  type ShiftKind,
  type ShiftStatus,
  shiftKinds,
} from '../roster';
import {
  type AppointmentService,
  createId,
  OverlappingShiftError,
  removeShift,
  saveShifts,
  useMonthShifts,
  usePersonShifts,
  usePlaces,
  useRooms,
  useServices,
} from '../roster.resource';
import { RosterWarnings } from '../roster-warnings.component';
import { TimeField } from '../time-field.component';
import { useShiftNames } from '../use-shift-names';
import { DaysField } from './days-field.component';
import { ProfessionalField } from './professional-field.component';
import styles from './shift-form.scss';

export interface ShiftFormProps {
  month: string;
  /** Who the new shifts are for, when it is already known. */
  providerName?: string;
  providerUuid?: string;
  /** The shift to change. Without it, the form adds new ones. */
  shiftId?: string;
}

export interface ShiftFormValues {
  capacity: string;
  days: Array<string>;
  endTime: string;
  kind: ShiftKind | '';
  notes: string;
  place: string;
  professional: PickerOption | null;
  service: string;
  slotMinutes: string;
  startTime: string;
  status: ShiftStatus;
}

const notesLength = 255;
const defaultSlotMinutes = 20;

/** Rules for a whole number that is not zero. */
const isCount = (text: string) => /^[1-9]\d{0,2}$/.test(text.trim());

interface ShiftEditorProps extends Pick<Workspace2DefinitionProps, 'closeWorkspace'> {
  month: string;
  onDirtyChange: (isDirty: boolean) => void;
  places: Array<{ display: string; uuid: string }>;
  professional: PickerOption | null;
  refresh: () => void;
  rooms: Array<RoomHours>;
  services: Array<AppointmentService>;
  shift?: Shift;
  shifts: Array<Shift>;
}

const ShiftEditor: React.FC<ShiftEditorProps> = ({
  closeWorkspace,
  month,
  onDirtyChange,
  places,
  professional: initialProfessional,
  refresh,
  rooms,
  services,
  shift,
  shifts,
}) => {
  const { t } = useTranslation();
  const { kinds, statuses } = useShiftNames();
  const [notice, setNotice] = useState<FormNotice | null>(null);
  const {
    control,
    formState: { isDirty, isSubmitting },
    getValues,
    handleSubmit,
    reset,
    setValue,
  } = useForm<ShiftFormValues>({
    defaultValues: {
      capacity: String(shift?.capacityPerSlot || 1),
      days: shift ? [shift.date] : [],
      endTime: shift?.endTime ?? '',
      kind: shift?.kind ?? '',
      notes: shift?.notes ?? '',
      place: shift?.locationUuid ?? '',
      professional: initialProfessional,
      service: shift?.serviceUuid ?? '',
      slotMinutes: String(shift?.slotMinutes || defaultSlotMinutes),
      startTime: shift?.startTime ?? '',
      status: shift?.status ?? 'draft',
    },
  });
  const values = useWatch({ control }) as ShiftFormValues;
  const { professional } = values;
  const { data: shiftsBefore } = usePersonShifts(addMonths(month, -1), professional?.uuid);
  const { data: shiftsAfter } = usePersonShifts(addMonths(month, 1), professional?.uuid);

  useEffect(() => onDirtyChange(isDirty), [isDirty, onDirtyChange]);

  /** What the person already has, besides the shift that is being changed. */
  const others = useMemo(
    () => shifts.filter(({ id, providerUuid }) => providerUuid === professional?.uuid && id !== shift?.id),
    [professional, shift, shifts],
  );

  const createShift = (date: string, chosen: ShiftFormValues): Shift => {
    const place = places.find(({ uuid }) => uuid === chosen.place);
    const service = services.find(({ uuid }) => uuid === chosen.service);
    const notes = chosen.notes.trim();

    return {
      id: shift?.id ?? createId(),
      capacityPerSlot: Number(chosen.capacity) || 1,
      date,
      endTime: chosen.endTime,
      kind: chosen.kind || 'other',
      // What can no longer be chosen keeps the name that it had.
      locationName: place?.display ?? shift?.locationName ?? '',
      locationUuid: chosen.place,
      providerName: chosen.professional?.name ?? '',
      providerUuid: chosen.professional?.uuid ?? '',
      serviceName: chosen.service ? (service?.name ?? shift?.serviceName ?? '') : '',
      serviceUuid: chosen.service,
      slotMinutes: Number(chosen.slotMinutes) || defaultSlotMinutes,
      startTime: chosen.startTime,
      status: chosen.status,
      ...(notes ? { notes } : {}),
    };
  };

  const hasHours = Boolean(values.startTime && values.endTime);
  const busyDays = new Set(
    hasHours
      ? getDaysOfMonth(month).filter((day) => others.some((other) => overlap(other, createShift(day, values))))
      : [],
  );
  const chosenShifts = hasHours ? values.days.map((day) => createShift(day, values)) : [];
  const review = reviewMonth(
    [...(shiftsBefore ?? []), ...others, ...chosenShifts, ...(shiftsAfter ?? [])],
    month,
    rooms,
  );
  const patients = chosenShifts.reduce((total, chosen) => total + countPlaces(chosen), 0);

  const proposeHours = (kind: string) => {
    const { endTime, startTime } = shiftKinds[kind as ShiftKind] ?? shiftKinds.other;
    if (startTime) {
      setValue('startTime', startTime, { shouldDirty: true, shouldValidate: true });
      setValue('endTime', endTime, { shouldDirty: true, shouldValidate: true });
    }
  };

  const proposeMinutes = (serviceUuid: string) => {
    const minutes = services.find(({ uuid }) => uuid === serviceUuid)?.durationMins;
    if (minutes) {
      setValue('slotMinutes', String(minutes), { shouldDirty: true });
    }
  };

  const save = async (chosen: ShiftFormValues) => {
    setNotice(null);
    try {
      await saveShifts(
        month,
        chosen.professional.uuid,
        chosen.days.map((day) => createShift(day, chosen)),
        shift?.id,
      );
    } catch (refusal) {
      setNotice({
        reason:
          refusal instanceof OverlappingShiftError
            ? t('changedMeanwhile', 'Otra persona le dio un turno a esa hora. Revise los días.')
            : getUserFacingErrorMessage(refusal, getCoreTranslation('tryAgain')),
        title: t('shiftsNotSaved', 'No se pudieron guardar los turnos'),
      });
      refresh();
      return;
    }
    refresh();
    showSnackbar({ kind: 'success', subtitle: chosen.professional.name, title: t('shiftsSaved', 'Turnos guardados') });
    if (shift) {
      closeWorkspace({ discardUnsavedChanges: true });
    } else {
      // Somebody's month has several kinds of shifts: what was saved is seen in the calendar, ready for the next one.
      reset({ ...getValues(), days: [], notes: '' });
    }
  };

  const removeThisShift = async () => {
    await removeShift(month, shift);
    refresh();
    showSnackbar({ kind: 'success', subtitle: shift.providerName, title: t('shiftRemoved', 'Turno eliminado') });
    closeWorkspace({ discardUnsavedChanges: true });
  };

  const required = { required: getCoreTranslation('required') };
  const countRules = {
    validate: (text: string) => isCount(text) || t('wholeNumber', 'Escriba un número entero mayor que cero'),
  };

  return (
    <FormLayout
      buttons={
        <>
          <FormButton disabled={isSubmitting} kind="secondary" onClick={() => closeWorkspace()}>
            {getCoreTranslation(shift ? 'cancel' : 'close')}
          </FormButton>
          <FormButton disabled={isSubmitting} isWorking={isSubmitting} type="submit">
            {getCoreTranslation('save')}
          </FormButton>
        </>
      }
      notice={notice}
      onSubmit={handleSubmit(save)}
    >
      {shift ? <p className={styles.professional}>{shift.providerName}</p> : <ProfessionalField control={control} />}
      <FormSection title={t('shift', 'Turno')}>
        <FieldGrid>
          <WholeRow>
            <SelectField
              control={control}
              label={t('shiftKind', 'Tipo de turno')}
              name="kind"
              onValueChange={proposeHours}
              options={(Object.keys(shiftKinds) as Array<ShiftKind>).map((kind) => ({
                label: kinds[kind],
                value: kind,
              }))}
              rules={required}
            />
          </WholeRow>
        </FieldGrid>
        <FieldGrid size="short">
          <TimeField control={control} label={t('startTime', 'Empieza')} name="startTime" rules={required} />
          <TimeField control={control} label={t('endTime', 'Termina')} name="endTime" rules={required} />
        </FieldGrid>
        <SelectField
          control={control}
          label={t('room', 'Ambiente')}
          name="place"
          options={withCurrent(
            places.map(({ display, uuid }) => ({ label: display, value: uuid })),
            shift?.locationName,
            shift?.locationUuid,
          )}
          rules={required}
        />
      </FormSection>
      <FormSection title={shift ? t('day', 'Día') : t('days', 'Días')}>
        <DaysField busyDays={busyDays} control={control} isSingle={Boolean(shift)} month={month} shifts={others} />
      </FormSection>
      <FormSection
        description={t('slotsDescription', 'Solo si los pacientes piden cita para este turno.')}
        title={t('slots', 'Cupos')}
      >
        <SelectField
          control={control}
          emptyText={t('withoutSlots', 'Sin cupos')}
          label={t('service', 'Servicio')}
          name="service"
          onValueChange={proposeMinutes}
          options={withCurrent(
            services.map(({ name, uuid }) => ({ label: name, value: uuid })),
            shift?.serviceName,
            shift?.serviceUuid,
          )}
        />
        {values.service ? (
          <FieldGrid size="short">
            <TextField
              control={control}
              inputMode="numeric"
              label={t('slotMinutes', 'Minutos por cupo')}
              name="slotMinutes"
              rules={countRules}
            />
            <TextField
              control={control}
              inputMode="numeric"
              label={t('patientsPerSlot', 'Pacientes por cupo')}
              name="capacity"
              rules={countRules}
            />
          </FieldGrid>
        ) : null}
      </FormSection>
      {shift ? (
        <ChoiceField
          control={control}
          label={t('status', 'Estado')}
          name="status"
          options={(['draft', 'published', 'suspended'] as const).map((status) => ({
            label: statuses[status],
            value: status,
          }))}
        />
      ) : null}
      <TextAreaField
        control={control}
        label={t('notesOptional', 'Notas (opcional)')}
        maxCount={notesLength}
        name="notes"
      />
      {professional ? (
        <div className={styles.summary}>
          <p>
            {t('hoursOfMonth', 'Horas del mes: {{hours}} de {{limit}}', {
              hours: Number(review.hours.toFixed(1)),
              limit: monthlyHours,
            })}
          </p>
          {chosenShifts.length ? (
            <p>
              {t('chosenShifts', 'Este turno: {{hours}} horas en {{count}} días', {
                count: chosenShifts.length,
                hours: Number(chosenShifts.reduce((total, chosen) => total + getHours(chosen), 0).toFixed(1)),
              })}
            </p>
          ) : null}
          {patients ? <p>{t('chosenSlots', 'Pacientes que podrán venir: {{count}}', { count: patients })}</p> : null}
          <RosterWarnings review={review} />
        </div>
      ) : null}
      {shift ? (
        <RemovalSection
          explanation={t(
            'removeShiftExplanation',
            'Desaparecerá del rol. Si ya se publicó, es mejor suspenderlo para que quede constancia.',
          )}
          modal="staff-scheduling-removal-modal"
          onRemove={removeThisShift}
          title={t('removeShiftOf', '¿Eliminar el turno del {{day}}?', {
            day: formatDay(shift.date),
            interpolation: { escapeValue: false },
          })}
        >
          {t('removeShift', 'Eliminar turno')}
        </RemovalSection>
      ) : null}
    </FormLayout>
  );
};

/** Gives somebody a shift in as many days of a month as needed, or changes one that they have. */
const ShiftForm: React.FC<Workspace2DefinitionProps<ShiftFormProps>> = ({ closeWorkspace, workspaceProps }) => {
  const { t } = useTranslation();
  const { month, providerName, providerUuid, shiftId } = workspaceProps;
  const { data: shifts, error: shiftsFailure, refresh } = useMonthShifts(month);
  const { data: rooms, error: roomsFailure } = useRooms();
  const { data: places, error: placesFailure } = usePlaces();
  // Without services there are no slots, but shifts can be programmed.
  const { data: services, error: servicesFailure } = useServices();
  const shift = shifts?.find(({ id }) => id === shiftId);
  const professional = useMemo(
    () => (providerUuid ? { name: providerName, uuid: providerUuid } : null),
    [providerName, providerUuid],
  );

  return (
    <FormPanel
      closeWorkspace={closeWorkspace}
      error={shiftsFailure ?? roomsFailure ?? placesFailure}
      isGone={Boolean(shiftId && shifts && !shift)}
      isLoading={!shifts || !rooms || !places || (!services && !servicesFailure)}
      title={shiftId ? t('editShift', 'Editar turno') : t('programShifts', 'Programar turnos')}
    >
      {(onDirtyChange) => (
        <ShiftEditor
          closeWorkspace={closeWorkspace}
          month={month}
          onDirtyChange={onDirtyChange}
          places={places ?? []}
          professional={shift ? { name: shift.providerName, uuid: shift.providerUuid } : professional}
          refresh={refresh}
          rooms={rooms ?? []}
          services={services ?? []}
          shift={shift}
          shifts={shifts ?? []}
        />
      )}
    </FormPanel>
  );
};

export default ShiftForm;
