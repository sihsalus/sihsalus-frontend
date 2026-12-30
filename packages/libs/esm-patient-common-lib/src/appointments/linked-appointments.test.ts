import { type Visit } from '@openmrs/esm-framework';

import { getLinkedAppointmentUuids, terminalAppointmentStatuses } from './linked-appointments';

const linkTypeUuid = 'synthetic-appointment-link-type-uuid';
const otherTypeUuid = 'synthetic-other-attribute-type-uuid';

function visitWith(attributes: Array<{ typeUuid?: string; value?: unknown }> | undefined) {
  return {
    attributes: attributes?.map(({ typeUuid, value }, index) => ({
      uuid: `synthetic-attribute-${index}`,
      attributeType: typeUuid ? { uuid: typeUuid } : undefined,
      value,
    })),
  } as unknown as Pick<Visit, 'attributes'>;
}

describe('getLinkedAppointmentUuids', () => {
  it('returns every appointment linked to a shared visit, in the order they were linked', () => {
    const visit = visitWith([
      { typeUuid: linkTypeUuid, value: 'synthetic-appointment-1' },
      { typeUuid: otherTypeUuid, value: 'synthetic-unrelated-value' },
      { typeUuid: linkTypeUuid, value: 'synthetic-appointment-2' },
    ]);

    expect(getLinkedAppointmentUuids(visit, linkTypeUuid)).toEqual([
      'synthetic-appointment-1',
      'synthetic-appointment-2',
    ]);
  });

  it('trims the values and reports a repeated appointment once', () => {
    const visit = visitWith([
      { typeUuid: linkTypeUuid, value: ' synthetic-appointment-1 ' },
      { typeUuid: linkTypeUuid, value: 'synthetic-appointment-1' },
    ]);

    expect(getLinkedAppointmentUuids(visit, linkTypeUuid)).toEqual(['synthetic-appointment-1']);
  });

  it('ignores empty values and attributes without a type', () => {
    const visit = visitWith([
      { typeUuid: linkTypeUuid, value: '   ' },
      { typeUuid: linkTypeUuid, value: null },
      { typeUuid: linkTypeUuid },
      { value: 'synthetic-appointment-without-type' },
    ]);

    expect(getLinkedAppointmentUuids(visit, linkTypeUuid)).toEqual([]);
  });

  it('finds no linked appointment in a visit without attributes', () => {
    expect(getLinkedAppointmentUuids(visitWith(undefined), linkTypeUuid)).toEqual([]);
    expect(getLinkedAppointmentUuids(visitWith([]), linkTypeUuid)).toEqual([]);
  });

  it('finds no linked appointment when the link attribute type is not configured', () => {
    const visit = visitWith([{ typeUuid: linkTypeUuid, value: 'synthetic-appointment-1' }]);

    expect(getLinkedAppointmentUuids(visit, '')).toEqual([]);
  });
});

describe('terminalAppointmentStatuses', () => {
  it.each(['Completed', 'Cancelled', 'Missed'])('treats %s as a finished appointment', (status) => {
    expect(terminalAppointmentStatuses.has(status)).toBe(true);
  });

  it.each(['Requested', 'WaitList', 'Scheduled', 'Arrived', 'CheckedIn'])(
    'treats %s as an appointment still in progress',
    (status) => {
      expect(terminalAppointmentStatuses.has(status)).toBe(false);
    },
  );

  it('does not treat an unknown or differently cased status as finished', () => {
    expect(terminalAppointmentStatuses.has('completed')).toBe(false);
    expect(terminalAppointmentStatuses.has('')).toBe(false);
  });
});
