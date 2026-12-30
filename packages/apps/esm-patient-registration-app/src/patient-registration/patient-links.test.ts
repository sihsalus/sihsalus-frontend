import type { Session } from '@openmrs/esm-framework';

import { getMedicalRecordNumber, getPatientPageUrl, getUrlAfterSaving } from './patient-links';
import type { FormValues } from './patient-registration.types';
import { peruMedicalRecordPatientIdentifierTypeUuid } from './peru-registration-config';

const signInWith = (...privileges: Array<string>) =>
  ({ user: { privileges: privileges.map((display) => ({ display })) } }) as unknown as Session;
const clinicalStaff = signInWith('app:opciones.registrarPaciente', 'app:hoja.clinica');
const admissionStaff = signInWith('app:opciones.registrarPaciente');
const chartLink = `\${openmrsSpaBase}/patient/\${patientUuid}/chart`;

describe('getPatientPageUrl', () => {
  it('opens the chart for clinical staff', () => {
    expect(getPatientPageUrl('patient-uuid', clinicalStaff, '10045')).toMatch(/\/patient\/patient-uuid\/chart$/);
  });

  it('opens the search result or the details for staff without access to the chart', () => {
    expect(getPatientPageUrl('patient-uuid', admissionStaff, '100 45')).toMatch(/\/search\?query=100%2045$/);
    expect(getPatientPageUrl('patient-uuid', admissionStaff)).toMatch(/\/patient\/patient-uuid\/edit$/);
    expect(getPatientPageUrl('patient-uuid', null)).toMatch(/\/patient\/patient-uuid\/edit$/);
  });
});

describe('getUrlAfterSaving', () => {
  it('replaces the chart only for staff who cannot open it', () => {
    expect(getUrlAfterSaving(chartLink, 'patient-uuid', clinicalStaff, '10045')).toMatch(/\/chart$/);
    expect(getUrlAfterSaving(chartLink, 'patient-uuid', admissionStaff, '10045')).toMatch(/\/search\?query=10045$/);
  });

  it('respects another page configured by the site', () => {
    expect(getUrlAfterSaving(`\${openmrsSpaBase}/home`, 'patient-uuid', admissionStaff, '10045')).toMatch(/\/home$/);
  });
});

describe('getMedicalRecordNumber', () => {
  const identifiers = {
    dni: { identifierTypeUuid: 'dni-type', identifierValue: '12345678' },
    medicalRecord: {
      autoGeneration: true,
      identifierTypeUuid: peruMedicalRecordPatientIdentifierTypeUuid,
      identifierValue: 'auto-generated',
    },
  } as unknown as FormValues['identifiers'];

  it('reads the number that was generated while saving', () => {
    expect(getMedicalRecordNumber(identifiers, { medicalRecord: '10045' })).toBe('10045');
    expect(getMedicalRecordNumber(identifiers, {})).toBeUndefined();
  });

  it('reads the number of a registered patient', () => {
    const registered = {
      medicalRecord: { ...identifiers.medicalRecord, autoGeneration: false, identifierValue: '10045' },
    };

    expect(getMedicalRecordNumber(registered, {})).toBe('10045');
    expect(getMedicalRecordNumber(undefined, undefined)).toBeUndefined();
  });
});
