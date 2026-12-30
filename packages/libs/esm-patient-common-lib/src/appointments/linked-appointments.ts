import { openmrsFetch, restBaseUrl } from '@openmrs/esm-framework';

/**
 * Appointment statuses that no longer expect care. A visit shared by several
 * appointments stays open while any linked appointment is outside this set.
 * Matching is exact on purpose: an unknown or oddly cased status counts as
 * still in progress, so the visit is kept open when in doubt.
 */
export const terminalAppointmentStatuses: ReadonlySet<string> = new Set(['Completed', 'Cancelled', 'Missed']);

/**
 * The part of a visit needed to find its linked appointments. It is structural
 * so that any object carrying visit attributes fits: a visit from the framework,
 * a visit summary, or the visit nested in a queue entry.
 */
export interface LinkedAppointmentSource {
  attributes?: Array<{
    uuid?: string;
    voided?: boolean | null;
    value?: unknown;
    attributeType?: { uuid?: string | null } | null;
  }> | null;
}

/**
 * Returns the appointments linked to a visit. Each appointment that shares the
 * visit is stored as one visit attribute of the configured type, whose value is
 * the appointment UUID.
 *
 * Voided links and values that are not text are ignored. The attribute type and
 * the appointment UUIDs are compared without regard to letter case, and an
 * appointment linked more than once is reported once.
 */
export function getLinkedAppointmentUuids(
  source: LinkedAppointmentSource,
  appointmentVisitAttributeTypeUuid: string | null | undefined,
): Array<string> {
  const expectedAttributeTypeUuid = (appointmentVisitAttributeTypeUuid ?? '').trim().toLowerCase();
  if (!expectedAttributeTypeUuid) {
    return [];
  }

  const linkedAppointmentUuids = new Map<string, string>();
  for (const attribute of source.attributes ?? []) {
    const value = typeof attribute.value === 'string' ? attribute.value.trim() : '';
    if (!attribute.voided && value && attribute.attributeType?.uuid?.toLowerCase() === expectedAttributeTypeUuid) {
      linkedAppointmentUuids.set(value.toLowerCase(), value);
    }
  }
  return [...linkedAppointmentUuids.values()];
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
