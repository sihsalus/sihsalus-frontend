import type { LabResultObservation } from './laboratory-results.resource';
import type { Order } from './types';

export const resultOrder = {
  uuid: 'synthetic-order-1',
  orderNumber: 'SYN-LAB-001',
  action: 'NEW',
  fulfillerStatus: 'COMPLETED',
  dateActivated: '2026-09-20T09:15:00.000-0500',
  orderer: { uuid: 'synthetic-orderer', person: { uuid: 'synthetic-doctor', display: 'Solicitante de prueba' } },
  patient: {
    uuid: 'synthetic-patient',
    display: 'SYN-001 - Paciente de prueba',
    identifiers: [
      {
        uuid: 'synthetic-dni',
        identifier: '00000001',
        preferred: true,
        voided: false,
        identifierType: { uuid: 'dni-type', display: 'DNI' },
      },
      {
        uuid: 'synthetic-record',
        identifier: 'HC-0001',
        preferred: false,
        voided: false,
        identifierType: { uuid: '05a29f94-c0ed-11e2-94be-8c13b969e334', display: 'HC' },
      },
    ],
    person: {
      uuid: 'synthetic-person',
      display: 'Paciente de prueba',
      birthdate: '1986-03-02T00:00:00.000-0500',
      gender: 'F',
    },
  },
  encounter: {
    uuid: 'synthetic-encounter',
    visit: { uuid: 'synthetic-visit' },
    location: { uuid: 'synthetic-location', display: 'Servicio de prueba' },
  },
  concept: { uuid: 'synthetic-test', display: 'Prueba sintética' },
} as Order;

export const resultObservation: LabResultObservation = {
  uuid: 'synthetic-observation',
  person: { uuid: resultOrder.patient.uuid },
  encounter: { uuid: resultOrder.encounter.uuid },
  order: { uuid: resultOrder.uuid },
  concept: { uuid: resultOrder.concept.uuid, display: 'Prueba sintética', units: 'mg/dL' },
  obsDatetime: '2026-09-21T10:00:00.000-0500',
  voided: false,
  value: 0,
  referenceRange: { lowNormal: 0, hiNormal: 20 },
  comment: 'Comentario sintético',
};
