import { usePatient } from '@openmrs/esm-framework';
import { render, screen } from '@testing-library/react';
import { mockPatient } from 'test-utils';

import type { Appointment, AppointmentKind, AppointmentStatus } from '../../types';

import AppointmentDetails, { formatExactAge } from './appointment-details.component';

const appointment: Appointment = {
  uuid: '7cd38a6d-377e-491b-8284-b04cf8b8c6d8',
  appointmentNumber: '0000',
  patient: {
    identifier: '100GEJ',
    identifiers: [],
    name: 'John Wilson',
    uuid: '8673ee4f-e2ab-4077-ba55-4980f408773e',
    gender: 'M',
    age: '34',
  },
  service: {
    appointmentServiceId: 1,
    name: 'Outpatient',
    description: '',
    startTime: '',
    endTime: '',
    maxAppointmentsLimit: null,
    durationMins: undefined,
    location: {
      uuid: '8d6c993e-c2cc-11de-8d13-0010c6dffd0f',
    },
    uuid: 'e2ec9cf0-ec38-4d2b-af6c-59c82fa30b90',
    initialAppointmentStatus: 'Scheduled',
    creatorName: '',
  },
  provider: {
    uuid: 'f9badd80-ab76-11e2-9e96-0800200c9a66',
    person: { uuid: '24252571-dd5a-11e6-9d9c-0242ac150002', display: 'Dr James Cook' },
  },
  location: { name: 'HIV Clinic', uuid: '2131aff8-2e2a-480a-b7ab-4ac53250262b' },
  startDateTime: 1630326900000,
  endDateTime: 1630327200000,
  appointmentKind: 'WalkIn' as AppointmentKind.WALKIN,
  status: 'Scheduled' as AppointmentStatus.SCHEDULED,
  comments: 'Some comments',
  additionalInfo: null,
  providers: [{ uuid: '24252571-dd5a-11e6-9d9c-0242ac150002', display: 'Dr James Cook' }],
  recurring: false,
  voided: false,
  dateAppointmentScheduled: '',
  teleconsultationLink: null,
  extensions: {},
};

const mockUsePatient = vi.mocked(usePatient);

vi.mock('../../hooks/usePatientAppointmentHistory', () => ({
  usePatientAppointmentHistory: () => ({
    appointmentsCount: {
      completedAppointments: 1,
      missedAppointments: 2,
      cancelledAppointments: 3,
      upcomingAppointments: 4,
    },
  }),
}));

test('renders appointment details correctly', async () => {
  mockUsePatient.mockReturnValue({
    error: null,
    isLoading: false,
    patientUuid: mockPatient.id,
    patient: {
      resourceType: 'Patient',
      birthDate: '22-Mar-2020',
      telecom: [
        {
          value: '0899129989932',
        },
      ],
    },
  });

  render(<AppointmentDetails appointment={appointment} />);
  expect(screen.getByText(/Patient name/i)).toBeInTheDocument();
  expect(screen.getByText(/John Wilson/i)).toBeInTheDocument();
  expect(screen.getByText(/Age/i)).toBeInTheDocument();
  expect(screen.getByText('1 year 5 months 8 days')).toBeInTheDocument();
  expect(screen.getByText(/Gender/i)).toBeInTheDocument();
  expect(screen.getByText(/Male/i)).toBeInTheDocument();
  expect(screen.getByText(/Date of birth/i)).toBeInTheDocument();
  expect(screen.getByText(/Date of birth/i)).toBeInTheDocument();
  expect(screen.getByText(/22-Mar-2020/i)).toBeInTheDocument();
  expect(screen.getByText(/Phone number/i)).toBeInTheDocument();
  expect(screen.getByText(/0899129989932/i)).toBeInTheDocument();
  expect(screen.getByText(/Appointment Notes/i)).toBeInTheDocument();
  expect(screen.getByText(/Some comments/i)).toBeInTheDocument();
  expect(screen.getByText(/Responsible provider/i)).toBeInTheDocument();
  expect(screen.getByText(/Dr James Cook/i)).toBeInTheDocument();
  expect(screen.getByText('UPSS:', { exact: true })).toBeInTheDocument();
  expect(screen.getByText('HIV Clinic')).toBeInTheDocument();
  expect(screen.getByText(/Appointment type/i)).toBeInTheDocument();
  expect(screen.getByText('No programada presencial')).toBeInTheDocument();
  expect(screen.getByText(/Appointment History/i)).toBeInTheDocument();
  expect(screen.getByText(/Completed/i)).toBeInTheDocument();
  expect(screen.getByText('1', { exact: true })).toBeInTheDocument();
  expect(screen.getByText(/Missed/i)).toBeInTheDocument();
  expect(screen.getByText('2', { exact: true })).toBeInTheDocument();
  expect(screen.getByText(/Cancelled/i)).toBeInTheDocument();
  expect(screen.getByText('3', { exact: true })).toBeInTheDocument();
  expect(screen.getByText(/Upcoming/i)).toBeInTheDocument();
  expect(screen.getByText('4', { exact: true })).toBeInTheDocument();
});

test('formats an exact calendar age in years, months, and days', () => {
  expect(
    formatExactAge('1980-04-15', '2026-07-17T10:00:00-05:00', {
      day: 'día',
      days: 'días',
      month: 'mes',
      months: 'meses',
      year: 'año',
      years: 'años',
    }),
  ).toBe('46 años 3 meses 2 días');
});
