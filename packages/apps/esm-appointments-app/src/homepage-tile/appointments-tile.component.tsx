import { MetricTile } from '@openmrs/esm-patient-common-lib';
import React from 'react';
import { useTranslation } from 'react-i18next';

import { AppointmentStatus } from '../types';
import useAppointmentsData from './appointments.resource';

const AppointmentsTile: React.FC = () => {
  const { t } = useTranslation();
  const { data: appointments, error } = useAppointmentsData();
  const spaBase = (globalThis.spaBase ?? globalThis.getOpenmrsSpaBase()).replace(/\/$/, '');
  // The list of the day on the same page leaves cancelled appointments out; the number has to match it.
  const count = appointments?.filter((appointment) => appointment.status !== AppointmentStatus.CANCELLED).length;

  return (
    <MetricTile
      href={`${spaBase}/home/appointments`}
      label={t('scheduledForToday', 'Scheduled For Today')}
      value={error ? undefined : count}
    />
  );
};

export default AppointmentsTile;
