import { ExtensionSlot } from '@openmrs/esm-framework';
import { render, screen } from '@testing-library/react';

import { SihsalusPatientInfo } from './sihsalus-patient-info.component';

const mockExtensionSlot = vi.mocked(ExtensionSlot);

const patient = {
  birthDate: '1990-01-01',
  gender: 'female',
  id: 'patient-uuid',
  identifier: [
    {
      type: {
        coding: [{ code: '05a29f94-c0ed-11e2-94be-8c13b969e334' }],
        text: 'Historia Clinica',
      },
      value: '100005I',
    },
    {
      type: {
        coding: [{ code: '550e8400-e29b-41d4-a716-446655440001' }],
        text: 'DNI',
      },
      value: '79000001',
    },
  ],
  name: [{ text: 'Lucia Quispe' }],
  resourceType: 'Patient',
} as fhir.Patient;

describe('SihsalusPatientInfo', () => {
  beforeEach(() => {
    mockExtensionSlot.mockImplementation(() => null);
  });

  it('highlights DNI and does not display the clinical history identifier', () => {
    render(<SihsalusPatientInfo patient={patient} renderedFrom="patient-search" />);

    const dni = screen.getByText('79000001');

    expect(dni.tagName).toBe('STRONG');
    expect(screen.queryByText('100005I')).not.toBeInTheDocument();
  });

  it('shows the clinical history number of a patient without documents', () => {
    render(
      <SihsalusPatientInfo
        patient={{ ...patient, identifier: patient.identifier?.slice(0, 1) }}
        renderedFrom="patient-search"
      />,
    );

    expect(screen.getByText('100005I').tagName).toBe('STRONG');
  });

  it('does not classify an eight-digit clinical history number as DNI', () => {
    const patientWithoutDni = {
      ...patient,
      identifier: [
        {
          type: { coding: [{ code: 'clinical-history-type' }], text: 'Historia Clinica' },
          value: '12345678',
        },
        {
          type: { coding: [{ code: 'foreign-id-type' }], text: 'Carné de extranjería' },
          value: 'CE-1234',
        },
      ],
    } as fhir.Patient;

    render(<SihsalusPatientInfo patient={patientWithoutDni} renderedFrom="patient-search" />);

    expect(screen.getByText('CE-1234').tagName).toBe('STRONG');
    expect(screen.queryByText('12345678')).not.toBeInTheDocument();
  });
});
