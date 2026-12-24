import { type Order } from '@openmrs/esm-patient-common-lib';
import { mockOrders } from 'test-utils';

import { configSchema } from '../config-schema';
import { buildGeneralOrder, buildMedicationOrder, getOrderName, getPriorityConfig } from '.';

it.each([
  ['(NEW) Permethrin: 1.0 Ampule(s) Oral Once daily', 'Permethrin: 1.0 Ampule(s) Oral Once daily'],
  ['(REVISE) Ibuprofen', 'Ibuprofen'],
  ['Serum glucose (mmol)', 'Serum glucose (mmol)'],
])('names the order "%s" as "%s"', (display, name) => {
  expect(getOrderName({ display })).toBe(name);
});

describe('buildMedicationOrder', () => {
  it.each(['ROUTINE', 'STAT', 'ON_SCHEDULED_DATE'])(
    'preserves %s urgency and the native frequency while editing',
    (urgency) => {
      const order = {
        ...mockOrders.find((candidate) => candidate.type === 'drugorder'),
        urgency,
        scheduledDate: urgency === 'ON_SCHEDULED_DATE' ? '2026-09-08T12:00:00.000Z' : null,
        duration: null,
        durationUnits: null,
        frequency: { uuid: 'synthetic-once-frequency', display: 'Once' },
      } as unknown as Order;

      expect(buildMedicationOrder(order, 'REVISE')).toMatchObject({
        urgency,
        urgencyCode: urgency,
        scheduledDate: order.scheduledDate ? new Date(order.scheduledDate) : undefined,
        frequency: { valueCoded: 'synthetic-once-frequency', value: 'Once' },
        duration: null,
        durationUnit: null,
      });
    },
  );

  it.each(['RENEW', 'REVISE', 'DISCONTINUE'] as const)('tracks start-date intent for %s', (action) => {
    const order = mockOrders.find((candidate) => candidate.type === 'drugorder') as unknown as Order;
    const draft = buildMedicationOrder(order, action);
    expect(draft.startDateIsExplicit).toBe(action === 'DISCONTINUE');
    if (action === 'DISCONTINUE') {
      expect(draft.startDate).toBe(order.dateActivated);
    } else {
      expect((draft.startDate as Date).toDateString()).toBe(new Date().toDateString());
    }
  });

  it('preserves the submitted order identity and encounter context for a revision', () => {
    const order = mockOrders.find((candidate) => candidate.type === 'drugorder') as unknown as Order;

    expect(buildMedicationOrder(order, 'REVISE')).toMatchObject({
      action: 'REVISE',
      careSetting: order.careSetting.uuid,
      encounterUuid: order.encounter.uuid,
      orderer: order.orderer.uuid,
      previousOrder: order.uuid,
      uuid: order.uuid,
      visit: order.encounter.visit,
    });
  });
});

describe('buildGeneralOrder', () => {
  const savedOrder = {
    ...mockOrders.find((candidate) => candidate.type !== 'drugorder'),
    urgency: 'STAT',
    instructions: 'En ayunas ||priorityUuid:e724bdb6-2c75-4b6f-a00c-d43f2c372974||',
    orderReasonNonCoded: 'Neumonía',
  } as unknown as Order;

  it('recovers the chosen priority and the presumptive diagnosis to modify the order', () => {
    expect(buildGeneralOrder(savedOrder, 'REVISE')).toMatchObject({
      instructions: 'En ayunas',
      orderReasonNonCoded: 'Neumonía',
      urgency: 'e724bdb6-2c75-4b6f-a00c-d43f2c372974',
      urgencyCode: 'STAT',
    });
  });
});

describe('getPriorityConfig', () => {
  const priorities = configSchema.priorityConfigs._default as Parameters<typeof getPriorityConfig>[0];

  it.each([
    ['E724BDB6-2C75-4B6F-A00C-D43F2C372974', 'Emergencia'],
    ['STAT', 'Urgente'],
    ['ROUTINE', 'Rutina'],
    ['ON_SCHEDULED_DATE', 'Programado'],
    ['', undefined],
    [null, undefined],
  ])('reads %s as %s', (urgency, label) => {
    expect(getPriorityConfig(priorities, urgency)?.label).toBe(label);
  });
});
