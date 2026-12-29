import { useConfig, usePatient } from '@openmrs/esm-framework';
import dayjs from 'dayjs';
import { useMemo } from 'react';
import type { ConfigObject } from '../config-schema';
import { getNextCREDControlRecommendation } from '../utils/cred-control-intervals';
import { assignConfiguredAgeGroups, type CREDScheduledControl, generateCREDSchedule } from '../utils/cred-schedule-rules';

import useAppointmentsCRED from './useAppointmentsCRED';
import useEncountersCRED, { type CREDEncounter } from './useEncountersCRED';
import { useNeonatalDischarge } from './useNeonatalDischarge';

export type ControlStatus = 'completed' | 'scheduled' | 'overdue' | 'pending' | 'future';

export interface CREDControlWithStatus extends CREDScheduledControl {
  status: ControlStatus;
  encounterUuid?: string;
  encounterDate?: Date;
  appointmentUuid?: string;
  appointmentDate?: Date;
}

export interface UseCREDScheduleResult {
  controls: CREDControlWithStatus[];
  nextDueControl: CREDControlWithStatus | null;
  overdueControls: CREDControlWithStatus[];
  completedCount: number;
  totalCount: number;
  isLoading: boolean;
  error: Error | null;
  missingNeonatalDischarge?: boolean;
  neonatalValidationMessage?: ReturnType<typeof useNeonatalDischarge>['validationMessage'];
}

type DatedCREDEncounter = CREDEncounter & { encounterDatetime: string };

function hasEncounterDatetime(encounter: CREDEncounter): encounter is DatedCREDEncounter {
  return Boolean(encounter.encounterDatetime);
}

function hasValidControlNumber(encounter: CREDEncounter): encounter is CREDEncounter & { controlNumber: number } {
  return (
    typeof encounter.controlNumber === 'number' &&
    Number.isInteger(encounter.controlNumber) &&
    encounter.controlNumber >= 1 &&
    encounter.controlNumber <= 27
  );
}

function findUnassignedControlForDate(
  schedule: CREDScheduledControl[],
  date: Date,
  assignedControls: Set<number>,
): CREDScheduledControl | null {
  const candidateDate = dayjs(date);
  if (!candidateDate.isValid()) return null;

  return (
    schedule.find(
      (control) =>
        !assignedControls.has(control.controlNumber) &&
        !candidateDate.isBefore(dayjs(control.targetDate), 'day') &&
        !candidateDate.isAfter(dayjs(control.dueEndDate), 'day'),
    ) ?? null
  );
}

/**
 * Matches an encounter only to the configured age window in which it occurred.
 * A second encounter in the same window remains unmatched instead of completing
 * a future control that the child has not reached yet.
 */
export function matchEncountersToControls(
  schedule: CREDScheduledControl[],
  encounters: CREDEncounter[],
): Map<number, { uuid: string; date: Date }> {
  const matched = new Map<number, { uuid: string; date: Date }>();
  const assignedControls = new Set<number>();

  const validEncounters = encounters.filter(hasEncounterDatetime);
  const sortedEncounters = [...validEncounters].sort(
    (a, b) => new Date(a.encounterDatetime).getTime() - new Date(b.encounterDatetime).getTime(),
  );

  for (const enc of sortedEncounters) {
    const encDate = new Date(enc.encounterDatetime);
    const matchingControl = findUnassignedControlForDate(schedule, encDate, assignedControls);

    if (matchingControl) {
      matched.set(matchingControl.controlNumber, { uuid: enc.uuid, date: encDate });
      assignedControls.add(matchingControl.controlNumber);
    }
  }

  return matched;
}

/**
 * A single CRED control may produce several form encounters. Encounters saved in the
 * same visit and local calendar day belong to one clinical control.
 */
export function groupCREDControlEncounters(encounters: CREDEncounter[]): CREDEncounter[] {
  const groups = new Map<string, CREDEncounter>();
  const controlNumbersBySession = new Map<string, number>();
  const validEncounters = encounters
    .filter(hasEncounterDatetime)
    .sort(
      (first, second) => new Date(first.encounterDatetime).getTime() - new Date(second.encounterDatetime).getTime(),
    );

  validEncounters.forEach((encounter) => {
    if (hasValidControlNumber(encounter)) {
      const encounterDay = dayjs(encounter.encounterDatetime).format('YYYY-MM-DD');
      const sessionKey = `${encounter.visit?.uuid ?? 'no-visit'}:${encounterDay}`;
      controlNumbersBySession.set(sessionKey, encounter.controlNumber);
    }
  });

  validEncounters.forEach((encounter) => {
    const encounterDay = dayjs(encounter.encounterDatetime).format('YYYY-MM-DD');
    const sessionKey = `${encounter.visit?.uuid ?? 'no-visit'}:${encounterDay}`;
    const controlNumber = hasValidControlNumber(encounter)
      ? encounter.controlNumber
      : controlNumbersBySession.get(sessionKey);
    const controlKey = controlNumber ? `control-number:${controlNumber}` : `session:${sessionKey}`;

    if (!groups.has(controlKey)) {
      groups.set(controlKey, controlNumber ? { ...encounter, controlNumber } : encounter);
    }
  });

  return Array.from(groups.values());
}

/**
 * Matches appointments to their configured age window without allowing duplicate
 * appointments in one window to occupy later controls.
 */
export function matchAppointmentsToControls(
  schedule: CREDScheduledControl[],
  appointments: Array<{ uuid: string; startDateTime: string | number }>,
  completedControls: Set<number>,
): Map<number, { uuid: string; date: Date }> {
  const matched = new Map<number, { uuid: string; date: Date }>();
  const assignedControls = new Set<number>(completedControls);

  const sortedAppointments = [...appointments].sort(
    (a, b) => new Date(a.startDateTime).getTime() - new Date(b.startDateTime).getTime(),
  );

  for (const appt of sortedAppointments) {
    const apptDate = new Date(appt.startDateTime);
    const matchingControl = findUnassignedControlForDate(schedule, apptDate, assignedControls);

    if (matchingControl) {
      matched.set(matchingControl.controlNumber, {
        uuid: appt.uuid,
        date: apptDate,
      });
      assignedControls.add(matchingControl.controlNumber);
    }
  }

  return matched;
}

export function useCREDSchedule(patientUuid: string): UseCREDScheduleResult {
  const ageGroupsCRED = useConfig<ConfigObject>()?.ageGroupsCRED;
  const { patient, isLoading: isPatientLoading, error: patientError } = usePatient(patientUuid);
  const {
    encounters,
    isLoading: isEncountersLoading,
    error: encountersError,
    controlNumberError,
  } = useEncountersCRED(patientUuid);
  const { appointments, isLoading: isAppointmentsLoading, error: appointmentsError } = useAppointmentsCRED(patientUuid);

  const realControls = useMemo(() => groupCREDControlEncounters(encounters ?? []), [encounters]);
  const neonatal = useNeonatalDischarge(patientUuid, patient?.birthDate, realControls.length === 0);
  const error = (patientError ??
    encountersError ??
    controlNumberError ??
    appointmentsError ??
    neonatal.error ??
    null) as Error | null;
  // Partial history must not determine completed controls or the next control number.
  const isLoading = !error && (isPatientLoading || isEncountersLoading || isAppointmentsLoading || neonatal.isLoading);

  const controls = useMemo<CREDControlWithStatus[]>(() => {
    if (!patient?.birthDate || isLoading || error) return [];

    const schedule = assignConfiguredAgeGroups(generateCREDSchedule(patient.birthDate), ageGroupsCRED);
    const today = dayjs();

    // Match encounters to the age window in which each control occurred.
    const encounterMatches = matchEncountersToControls(schedule, realControls);

    // Match appointments to remaining controls
    const completedControlNumbers = new Set(encounterMatches.keys());
    const appointmentMatches = matchAppointmentsToControls(
      schedule,
      (appointments ?? [])
        .filter((a) => a.status !== 'Cancelled')
        .map((appointment) => ({
          ...appointment,
          startDateTime:
            appointment.startDateTime instanceof Date ? appointment.startDateTime.getTime() : appointment.startDateTime,
        })),
      completedControlNumbers,
    );

    return schedule.map((control): CREDControlWithStatus => {
      const encounter = encounterMatches.get(control.controlNumber);
      const appointment = appointmentMatches.get(control.controlNumber);

      let status: ControlStatus;

      if (encounter) {
        status = 'completed';
      } else if (appointment) {
        status = 'scheduled';
      } else if (today.isAfter(dayjs(control.dueEndDate), 'day')) {
        status = 'overdue';
      } else if (today.isSame(dayjs(control.targetDate), 'day') || today.isAfter(dayjs(control.targetDate), 'day')) {
        status = 'pending';
      } else {
        status = 'future';
      }

      return {
        ...control,
        status,
        encounterUuid: encounter?.uuid,
        encounterDate: encounter?.date,
        appointmentUuid: appointment?.uuid,
        appointmentDate: appointment?.date,
      };
    });
  }, [patient?.birthDate, realControls, appointments, ageGroupsCRED, isLoading, error]);

  const nextDueControl = useMemo(() => {
    if (!patient?.birthDate || isLoading || error || neonatal.missingDischarge) return null;

    const recommendation = getNextCREDControlRecommendation(
      patient.birthDate,
      realControls,
      (appointments ?? []).map((appointment) => ({
        uuid: appointment.uuid,
        startDateTime: appointment.startDateTime,
        status: appointment.status,
      })),
      new Date(),
      neonatal.dischargeDate,
    );
    if (!recommendation) return null;

    const schedule = assignConfiguredAgeGroups(generateCREDSchedule(patient.birthDate), ageGroupsCRED);
    const recommendationDate = dayjs(recommendation.targetDate);
    const scheduleContext =
      schedule.find(
        (control) =>
          !recommendationDate.isBefore(dayjs(control.targetDate), 'day') &&
          !recommendationDate.isAfter(dayjs(control.dueEndDate), 'day'),
      ) ??
      [...schedule].reverse().find((control) => !recommendationDate.isBefore(dayjs(control.targetDate), 'day')) ??
      schedule[0];

    if (!scheduleContext) return null;

    return {
      ...scheduleContext,
      controlNumber: recommendation.controlNumber,
      label: `Control ${recommendation.controlNumber}`,
      targetDate: recommendation.targetDate,
      dueEndDate: recommendation.targetDate,
      status: recommendation.status,
      appointmentUuid: recommendation.appointmentUuid,
      appointmentDate: recommendation.appointmentDate,
    };
  }, [
    ageGroupsCRED,
    appointments,
    patient?.birthDate,
    realControls,
    isLoading,
    error,
    neonatal.missingDischarge,
    neonatal.dischargeDate,
  ]);

  const overdueControls = useMemo(() => controls.filter((control) => control.status === 'overdue'), [controls]);

  const completedCount = useMemo(() => Math.min(realControls.length, 27), [realControls]);

  return {
    controls,
    nextDueControl,
    overdueControls,
    completedCount,
    totalCount: controls.length,
    isLoading,
    error,
    missingNeonatalDischarge: neonatal.missingDischarge,
    neonatalValidationMessage: neonatal.validationMessage,
  };
}
