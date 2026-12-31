import { Button, InlineLoading } from '@carbon/react';
import { navigate, showModal, useConfig, userHasAccess, useSession } from '@openmrs/esm-framework';
import dayjs from 'dayjs';
import isToday from 'dayjs/plugin/isToday';
import utc from 'dayjs/plugin/utc';
import React from 'react';
import { useTranslation } from 'react-i18next';

import { type ConfigObject } from '../../config-schema';
import { appointmentsCheckoutPrivileges, appointmentsEditPrivileges } from '../../constants';
import { canTransition } from '../../helpers';
import { useTodaysVisits } from '../../hooks/useTodaysVisits';
import { type Appointment, AppointmentStatus } from '../../types';

import styles from './appointments-actions.scss';
import CheckInButton from './checkin-button.component';

dayjs.extend(utc);
dayjs.extend(isToday);

interface AppointmentsActionsProps {
  appointment: Appointment;
  checkInOnly?: boolean;
}

const AppointmentsActions: React.FC<AppointmentsActionsProps> = ({ appointment, checkInOnly = false }) => {
  const { t } = useTranslation();
  const { appointmentVisitAttributeTypeUuid, checkInButton, checkOutButton } = useConfig<ConfigObject>();
  const session = useSession();
  const canCheckIn = userHasAccess(appointmentsEditPrivileges, session?.user);
  const canCheckOut = !checkInOnly && userHasAccess(appointmentsCheckoutPrivileges, session?.user);
  const { visits, isLoading: areVisitsLoading, error: visitsError, mutateVisit } = useTodaysVisits();

  const patientUuid = appointment.patient.uuid;
  const visitDate = dayjs(appointment.startDateTime);

  const hasActiveVisit = visits?.some(
    (visit) => visit?.patient?.uuid === patientUuid && visit?.startDatetime && !visit?.stopDatetime,
  );
  const hasLinkedActiveVisit = visits?.some(
    (visit) =>
      visit?.patient?.uuid === patientUuid &&
      visit?.startDatetime &&
      !visit?.stopDatetime &&
      Boolean(appointmentVisitAttributeTypeUuid) &&
      (visit.attributes ?? []).some(
        (attribute) =>
          attribute.attributeType?.uuid === appointmentVisitAttributeTypeUuid &&
          String(attribute.value ?? '').trim() === appointment.uuid,
      ),
  );

  const isTodaysAppointment = visitDate.isToday();
  const isCheckedIn = appointment.status === AppointmentStatus.CHECKEDIN;
  const isCompleted = appointment.status === AppointmentStatus.COMPLETED;
  const isCancelled = appointment.status === AppointmentStatus.CANCELLED;
  const isCheckInCandidate =
    canCheckIn &&
    checkInButton.enabled &&
    isTodaysAppointment &&
    canTransition(appointment.status, AppointmentStatus.CHECKEDIN);
  const canAssessAppointmentVisitLink = Boolean(appointmentVisitAttributeTypeUuid) && !areVisitsLoading && !visitsError;
  const needsAdmissionReconciliation = isCheckedIn && canAssessAppointmentVisitLink && !hasLinkedActiveVisit;

  const handleCheckout = () => {
    if (checkOutButton.customUrl) {
      navigate({
        to: checkOutButton.customUrl,
        templateParams: {
          patientUuid,
          appointmentUuid: appointment.uuid,
        },
      });
    } else {
      const dispose = showModal('end-appointment-modal', {
        closeModal: () => {
          mutateVisit();
          dispose();
        },
        patientUuid,
        appointmentUuid: appointment.uuid,
      });
    }
  };

  const renderVisitStatus = () => {
    if (areVisitsLoading && !isCancelled && (!checkInOnly || isCheckInCandidate)) {
      return <InlineLoading description={t('verifyingVisit', 'Verificando consulta…')} />;
    }

    switch (true) {
      case isCancelled:
        return null;

      case isCompleted:
        if (canCheckOut && canAssessAppointmentVisitLink && hasLinkedActiveVisit) {
          return (
            <Button onClick={handleCheckout} kind="tertiary" size="sm">
              {t('reconcileCheckout', 'Regularizar cierre')}
            </Button>
          );
        }
        return null;

      // Today's visits cannot establish whether a historical arrival still needs reconciliation.
      case canCheckOut && checkOutButton.enabled && isCheckedIn && isTodaysAppointment:
        return (
          <Button
            onClick={handleCheckout}
            kind="danger--tertiary"
            size="sm"
            title={
              needsAdmissionReconciliation
                ? t(
                    'reconcileAdmissionDescription',
                    'La cita tiene la llegada registrada pero no tiene una consulta activa vinculada. Revise y regularice su estado.',
                  )
                : undefined
            }
          >
            {needsAdmissionReconciliation
              ? t('reconcileAdmission', 'Regularizar admisión')
              : t('finishCare', 'Finish care')}
          </Button>
        );

      case isCheckInCandidate && !checkInButton.showIfActiveVisit && Boolean(visitsError): {
        const retryLabel = t('retryVisitCheck', 'Retry visit check');
        return (
          <Button kind="ghost" size="sm" aria-label={retryLabel} title={retryLabel} onClick={() => void mutateVisit()}>
            {t('retry', 'Retry')}
          </Button>
        );
      }

      case isCheckInCandidate && (!hasActiveVisit || checkInButton.showIfActiveVisit):
        return <CheckInButton patientUuid={patientUuid} appointment={appointment} mutateVisits={mutateVisit} />;

      default:
        return null;
    }
  };

  return <div className={styles.container}>{renderVisitStatus()}</div>;
};

export default AppointmentsActions;
