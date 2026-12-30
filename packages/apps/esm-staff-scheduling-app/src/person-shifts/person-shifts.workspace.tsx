import { Button, SkeletonText, Tag, type TagProps } from '@carbon/react';
import {
  ErrorState,
  getCoreTranslation,
  isDesktop,
  useLayoutType,
  Workspace2,
  type Workspace2DefinitionProps,
} from '@openmrs/esm-framework';
import { RequirePrivilege } from '@sihsalus/esm-rbac';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { rosterEditPrivilege } from '../constants';
import { DamagedNotice } from '../damaged-notice.component';
import { formatDay, formatMonth } from '../dates';
import { EditableName } from '../edit-access.component';
import { countPlaces, getHours, monthlyHours, reviewMonth, type ShiftStatus, sortByStart } from '../roster';
import { DamagedRosterError, useMonthShifts, useRooms } from '../roster.resource';
import { RosterWarnings } from '../roster-warnings.component';
import { type ShiftFormProps } from '../shift-form/shift-form.workspace';
import { useShiftNames } from '../use-shift-names';
import styles from './person-shifts.scss';

export interface PersonShiftsProps {
  month: string;
  providerName: string;
  providerUuid: string;
}

const colors: Record<ShiftStatus, TagProps<'div'>['type']> = {
  draft: 'outline',
  published: 'blue',
  suspended: 'gray',
};

/** Every shift that somebody has in a month, each one with the way to change it. */
const PersonShifts: React.FC<Workspace2DefinitionProps<PersonShiftsProps>> = ({
  launchChildWorkspace,
  workspaceProps,
}) => {
  const { t } = useTranslation();
  const { kinds, statuses } = useShiftNames();
  const { month, providerName, providerUuid } = workspaceProps;
  const { data, error } = useMonthShifts(month);
  const { data: rooms } = useRooms();
  const size = isDesktop(useLayoutType()) ? 'md' : 'lg';
  const shifts = sortByStart((data ?? []).filter((shift) => shift.providerUuid === providerUuid));
  const review = reviewMonth(shifts, month, rooms ?? []);

  const openForm = (shiftId?: string) => {
    const formProps: ShiftFormProps = { month, providerName, providerUuid, shiftId };
    launchChildWorkspace('shift-form', formProps);
  };

  let content: React.ReactNode;
  if (data) {
    content = (
      <>
        <p className={styles.hours}>
          {t('hoursOfMonth', 'Horas del mes: {{hours}} de {{limit}}', {
            hours: Number(review.hours.toFixed(1)),
            limit: monthlyHours,
          })}
        </p>
        <RosterWarnings review={review} />
        {shifts.length ? (
          <ul className={styles.shifts}>
            {shifts.map((shift) => (
              <li key={shift.id}>
                <div className={styles.day}>
                  <EditableName onClick={() => openForm(shift.id)}>{formatDay(shift.date)}</EditableName>
                  <Tag size="sm" type={colors[shift.status]}>
                    {statuses[shift.status]}
                  </Tag>
                </div>
                <p>
                  {t('shiftHours', '{{kind}}, {{startTime}} - {{endTime}} ({{hours}} h)', {
                    endTime: shift.endTime,
                    hours: Number(getHours(shift).toFixed(1)),
                    kind: kinds[shift.kind],
                    startTime: shift.startTime,
                  })}
                </p>
                <p>{shift.locationName}</p>
                {shift.serviceUuid ? (
                  <p>
                    {shift.serviceName} · {t('slotCount', '{{count}} cupos', { count: countPlaces(shift) })}
                  </p>
                ) : null}
                {shift.notes ? <p>{shift.notes}</p> : null}
              </li>
            ))}
          </ul>
        ) : (
          <p>{t('noShifts', 'Aún no hay turnos programados en este mes.')}</p>
        )}
      </>
    );
  } else if (error) {
    content =
      error instanceof DamagedRosterError ? (
        <DamagedNotice answer={error} />
      ) : (
        <ErrorState error={error} headerTitle={t('shifts', 'Turnos')} />
      );
  } else {
    content = (
      <div aria-label={getCoreTranslation('loading')} role="progressbar">
        <SkeletonText lineCount={6} paragraph />
      </div>
    );
  }

  return (
    <Workspace2 title={t('shiftsOfPerson', 'Turnos del profesional')}>
      <div className={styles.panel}>
        <div className={styles.header}>
          <h3>{providerName}</h3>
          <p>{formatMonth(month)}</p>
        </div>
        <RequirePrivilege hideUnauthorized privilege={rosterEditPrivilege}>
          <Button className={styles.add} kind="tertiary" onClick={() => openForm()} size={size}>
            {t('programShifts', 'Programar turnos')}
          </Button>
        </RequirePrivilege>
        {content}
      </div>
    </Workspace2>
  );
};

export default PersonShifts;
