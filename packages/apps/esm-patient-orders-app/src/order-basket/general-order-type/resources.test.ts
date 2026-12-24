import { type OrderableConcept, type OrderBasketItem } from '@openmrs/esm-patient-common-lib';

import { type PriorityConfig } from '../../config-schema';
import { createEmptyOrder, maxDiagnosisLength, prepOrderPostData, summarizeDiagnoses } from './resources';

describe('general order resources', () => {
  const orderTypeUuid = 'f3c2e4b6-8b5a-11e5-8e9b-12345678901b';
  const concept = {
    uuid: 'c1130000-0000-4000-8000-000000000173',
    display: 'Interconsulta odontologica',
  } as OrderableConcept;

  it('stores the order type on new general order basket items', () => {
    expect(createEmptyOrder(concept, 'provider-uuid', orderTypeUuid)).toMatchObject({
      action: 'NEW',
      concept,
      orderer: 'provider-uuid',
      orderType: orderTypeUuid,
    });
  });

  it('includes orderType when preparing a new general order post payload', () => {
    const order = {
      ...createEmptyOrder(concept, 'provider-uuid', orderTypeUuid),
      urgency: 'priority-concept-uuid',
      urgencyCode: 'ROUTINE',
      instructions: 'Evaluar por odontologia',
    } as OrderBasketItem;

    expect(prepOrderPostData(order, 'patient-uuid', 'encounter-uuid', 'care-setting-uuid')).toMatchObject({
      action: 'NEW',
      type: 'order',
      patient: 'patient-uuid',
      careSetting: 'care-setting-uuid',
      orderer: 'provider-uuid',
      encounter: 'encounter-uuid',
      concept: concept.uuid,
      orderType: orderTypeUuid,
      instructions: 'Evaluar por odontologia',
      urgency: 'ROUTINE',
    });
  });

  it('uses the care setting carried by a custom order basket item', () => {
    const order = {
      ...createEmptyOrder(concept, 'provider-uuid', orderTypeUuid),
      careSetting: 'outpatient-care-setting',
      urgencyCode: 'ROUTINE',
    } as OrderBasketItem;

    expect(prepOrderPostData(order, 'patient-uuid', 'encounter-uuid')).toMatchObject({
      careSetting: 'outpatient-care-setting',
      encounter: 'encounter-uuid',
      orderType: orderTypeUuid,
      patient: 'patient-uuid',
    });
  });

  it('fails closed when neither configuration nor the basket item supplies a care setting', () => {
    const order = createEmptyOrder(concept, 'provider-uuid', orderTypeUuid);

    expect(() => prepOrderPostData(order, 'patient-uuid', 'encounter-uuid')).toThrow(
      'A care setting is required to submit a general order.',
    );
  });

  it.each(['NEW', 'REVISE'] as const)(
    'sends the chosen priority and the presumptive diagnosis in a %s order',
    (action) => {
      const urgent: PriorityConfig = {
        conceptUuid: 'b96959db-2106-4ce7-b39b-6fcb2ca88cda',
        label: 'Urgente',
        urgency: 'STAT',
      };
      const order: OrderBasketItem = {
        ...createEmptyOrder(concept, 'provider-uuid', orderTypeUuid, urgent),
        action,
        instructions: 'En ayunas',
        orderReasonNonCoded: 'Neumonía',
      };

      expect(prepOrderPostData(order, 'patient-uuid', 'encounter-uuid', 'care-setting-uuid')).toMatchObject({
        action,
        instructions: `En ayunas ||priorityUuid:${urgent.conceptUuid}||`,
        orderReasonNonCoded: 'Neumonía',
        urgency: 'STAT',
      });
    },
  );

  it('joins the diagnoses of the visit without cutting any of them', () => {
    expect(summarizeDiagnoses(['Neumonía', 'Anemia'])).toBe('Neumonía; Anemia');
    expect(summarizeDiagnoses(['Neumonía', 'x'.repeat(maxDiagnosisLength), 'Anemia'])).toBe('Neumonía; Anemia');
    expect(summarizeDiagnoses([])).toBe('');
  });
});
