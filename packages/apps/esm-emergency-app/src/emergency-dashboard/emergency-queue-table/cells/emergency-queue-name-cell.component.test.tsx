import { getDefaultsFromConfigSchema, useConfig } from '@openmrs/esm-framework';
import { render, renderHook, screen } from '@testing-library/react';
import { type Config, configSchema } from '../../../config-schema';
import type { EmergencyQueueEntry } from '../../../resources/emergency.resource';
import { useEmergencyQueueColumns } from '../emergency-queue-columns.resource';
import { EmergencyQueueNameCell } from './emergency-queue-name-cell.component';

const config = getDefaultsFromConfigSchema(configSchema) as Config;
const { pendingUuid } = config.patientRegistration.identificationStatusConcepts;
const unconsciousConceptUuid = '4e494787-86c2-4de6-8c4d-06431f2c4150';

const getIdentifier = (type: string, identifier: string) => ({
  uuid: `synthetic-${type}`,
  display: `${type} = ${identifier}`,
  identifier,
  identifierType: { uuid: `synthetic-type-${type}`, display: type },
});

const identified = {
  uuid: 'synthetic-entry',
  patient: {
    uuid: 'synthetic-patient',
    display: '100002U - Synthetic Patient',
    identifiers: [getIdentifier('N° Historia Clínica', '100002U'), getIdentifier('DNI', '00000001')],
    person: {
      uuid: 'synthetic-person',
      display: 'Synthetic Patient',
      gender: 'F',
      birthdate: `${new Date().getFullYear() - 36}-01-01T00:00:00.000-0500`,
      attributes: [],
    },
  },
} as unknown as EmergencyQueueEntry;

const unidentified = {
  uuid: 'synthetic-unknown-entry',
  patient: {
    uuid: 'synthetic-unknown-patient',
    display: '100003R - DESCONOCIDO (100003R)',
    identifiers: [getIdentifier('N° Historia Clínica', '100003R')],
    person: {
      uuid: 'synthetic-unknown-person',
      display: 'DESCONOCIDO (100003R)',
      gender: 'U',
      attributes: [
        { attributeType: { display: 'Estado de Identificación en Admisión' }, value: { uuid: pendingUuid } },
        {
          attributeType: { display: 'Condición de Comunicación al Ingreso' },
          value: { uuid: unconsciousConceptUuid, display: 'Inconsciente' },
        },
      ],
    },
  },
} as unknown as EmergencyQueueEntry;

beforeEach(() => {
  vi.mocked(useConfig<Config>).mockReturnValue(config);
});

describe('EmergencyQueueNameCell', () => {
  it('shows who the patient is and opens the clinical history', () => {
    render(<EmergencyQueueNameCell queueEntry={identified} />);

    expect(screen.getByRole('link', { name: 'Synthetic Patient' })).toHaveAttribute(
      'href',
      '/spa/patient/synthetic-patient/chart',
    );
    expect(screen.getByText('36 years · Female · HC 100002U · DNI 00000001')).toBeInTheDocument();
    expect(screen.queryByText(/Identificación/)).not.toBeInTheDocument();
  });

  it('warns that the patient is not identified nor able to communicate', () => {
    render(<EmergencyQueueNameCell queueEntry={unidentified} />);

    expect(screen.getByText('HC 100003R')).toBeInTheDocument();
    expect(screen.getByText('Identificación: Pendiente')).toBeInTheDocument();
    expect(screen.getByText('Inconsciente')).toBeInTheDocument();
  });
});

it.each([
  ['name', identified, 'Synthetic Patient'],
  ['HC number', identified, '100002U'],
  ['document', identified, '00000001'],
  ['identification', unidentified, 'Pendiente'],
  ['communication', unidentified, 'Inconsciente'],
])('lets the patient be found by the %s', (_data, queueEntry, text) => {
  const { result } = renderHook(() => useEmergencyQueueColumns(config.patientRegistration));
  const patientColumn = result.current.find(({ key }) => key === 'patient');

  expect(patientColumn?.getFilterableValue?.(queueEntry)).toContain(text);
});
