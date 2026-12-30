import { openmrsFetch, restBaseUrl, type Visit } from '@openmrs/esm-framework';

/**
 * Appointment statuses that no longer expect care. A visit shared by several
 * appointments stays open while any linked appointment is outside this set.
 * Matching is exact on purpose: an unknown or oddly cased status counts as
 * still in progress, so the visit is kept open when in doubt.
 */
export const terminalAppointmentStatuses: ReadonlySet<string> = new Set(['Completed', 'Cancelled', 'Missed']);

/**
 * Returns the appointments linked to a visit. Each appointment that shares the
 * visit is stored as one visit attribute of the configured type, whose value is
 * the appointment UUID.
 */
export function getLinkedAppointmentUuids(visit: Pick<Visit, 'attributes'>, attributeTypeUuid: string): Array<string> {
  return [
    ...new Set(
      (visit.attributes ?? [])
        .filter((attribute) => attribute.attributeType?.uuid === attributeTypeUuid)
        .map((attribute) => String(attribute.value ?? '').trim())
        .filter(Boolean),
    ),
  ];
}

/**
 * Reads the current status of one appointment. A failed read is thrown, never
 * reported as a status, so callers can tell "unknown" from "finished".
 */
export const getAppointmentStatus = async (appointmentUuid: string) => {
  const url = `${restBaseUrl}/appointment?uuid=${appointmentUuid}`;
  const { data } = await openmrsFetch<{ status?: string }>(url);
  return data?.status;
};
