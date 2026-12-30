import { openmrsFetch, restBaseUrl, type Visit } from '@openmrs/esm-framework';

import { getAppointmentStatus, getLinkedAppointmentUuids, terminalAppointmentStatuses } from './linked-appointments';

vi.mock('@openmrs/esm-framework', async () => ({
  ...(await vi.importActual('@openmrs/esm-framework')),
  openmrsFetch: vi.fn(),
}));

const mockOpenmrsFetch = vi.mocked(openmrsFetch);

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

function response(data: unknown) {
  return { data } as Awaited<ReturnType<typeof openmrsFetch>>;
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

describe('getAppointmentStatus', () => {
  beforeEach(() => {
    mockOpenmrsFetch.mockReset();
  });

  it('reads the status of the appointment from the server', async () => {
    mockOpenmrsFetch.mockResolvedValueOnce(response({ status: 'CheckedIn' }));

    await expect(getAppointmentStatus('synthetic-appointment-1')).resolves.toBe('CheckedIn');

    expect(mockOpenmrsFetch).toHaveBeenCalledWith(`${restBaseUrl}/appointment?uuid=synthetic-appointment-1`);
  });

  it('reports no status when the server answers without one', async () => {
    mockOpenmrsFetch.mockResolvedValueOnce(response({}));

    await expect(getAppointmentStatus('synthetic-appointment-1')).resolves.toBeUndefined();
  });

  it('fails instead of reporting a status when the read fails', async () => {
    mockOpenmrsFetch.mockRejectedValueOnce(new Error('synthetic network failure'));

    await expect(getAppointmentStatus('synthetic-appointment-1')).rejects.toThrow('synthetic network failure');
  });
});
