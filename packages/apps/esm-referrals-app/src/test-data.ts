import type { ReferralsConfig } from './config-schema';

/** Synthetic data shared by the tests of this module. */
export const config: ReferralsConfig = {
  referralEncounterTypeUuid: 'referral-type',
  concepts: {
    type: 'c-type',
    reason: 'c-reason',
    destination: 'c-destination',
    specialty: 'c-specialty',
    otherSpecialty: 'c-other-specialty',
    counterReferralResponse: 'c-response',
    counterReferralCondition: 'c-condition',
    improved: 'c-improved',
    unchanged: 'c-unchanged',
    worsened: 'c-worsened',
    deceased: 'c-deceased',
  },
};

function encounter(id: string, patientId: string, start: string) {
  return {
    resource: {
      resourceType: 'Encounter',
      id,
      subject: { reference: `Patient/${patientId}` },
      period: { start },
    },
  };
}

function patient(id: string, family: string, dni: string) {
  return {
    resource: {
      resourceType: 'Patient',
      id,
      name: [{ given: ['Paciente'], family }],
      identifier: [
        { use: 'official', type: { text: 'N° Historia Clínica' }, value: `HC-${dni}` },
        { use: 'usual', type: { text: 'DNI' }, value: dni },
      ],
    },
  };
}

function observation(encounterId: string, concept: string, value: string | { display: string }) {
  return {
    resource: {
      resourceType: 'Observation',
      encounter: { reference: `Encounter/${encounterId}` },
      code: { coding: [{ code: concept }] },
      ...(typeof value === 'string' ? { valueString: value } : { valueCodeableConcept: { coding: [value] } }),
    },
  };
}

export const bundle = {
  resourceType: 'Bundle',
  type: 'searchset',
  entry: [
    encounter('referral-pending', 'patient-pending', '2026-12-20T10:00:00-05:00'),
    encounter('referral-answered', 'patient-answered', '2026-12-10T10:00:00-05:00'),
    patient('patient-pending', 'Pendiente', '00000001'),
    patient('patient-answered', 'Respondido', '00000002'),
    observation('referral-pending', 'c-destination', '00000003 | Hospital Regional'),
    observation('referral-pending', 'c-specialty', { display: 'Otro' }),
    observation('referral-pending', 'c-other-specialty', 'Neurocirugía'),
    observation('referral-pending', 'c-type', { display: 'Urgencia' }),
    observation('referral-answered', 'c-destination', 'Hospital de Yurimaguas'),
    observation('referral-answered', 'c-response', 'Retorna para seguimiento'),
    observation('referral-answered', 'c-condition', { display: 'Mejorado' }),
  ],
} as unknown as fhir.Bundle;
