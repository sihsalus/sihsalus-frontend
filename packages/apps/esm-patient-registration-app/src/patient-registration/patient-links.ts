import { interpolateUrl, type Session, userHasAccess } from '@openmrs/esm-framework';

import type { FormValues } from './patient-registration.types';
import { peruMedicalRecordPatientIdentifierTypeUuid } from './peru-registration-config';

const clinicalChartPrivilege = 'app:hoja.clinica';

const getChartUrl = (patientUuid: string) => interpolateUrl(`\${openmrsSpaBase}/patient/${patientUuid}/chart`);

/**
 * Admission staff register patients but cannot open the chart, which would send them back with a
 * warning. They get the patient in the search page, where the next steps are: visit, appointment
 * or details.
 */
export function getPatientPageUrl(patientUuid: string, session?: Session | null, identifier?: string) {
  if (session?.user && userHasAccess(clinicalChartPrivilege, session.user)) {
    return getChartUrl(patientUuid);
  }

  return interpolateUrl(
    identifier
      ? `\${openmrsSpaBase}/search?query=${encodeURIComponent(identifier)}`
      : `\${openmrsSpaBase}/patient/${patientUuid}/edit`,
  );
}

/** Follows the link configured by the site. Only the chart depends on what the user can open. */
export function getUrlAfterSaving(
  submitLink: string,
  patientUuid: string,
  session?: Session | null,
  medicalRecordNumber?: string,
) {
  const configuredUrl = interpolateUrl(submitLink, { patientUuid });

  return configuredUrl === getChartUrl(patientUuid)
    ? getPatientPageUrl(patientUuid, session, medicalRecordNumber)
    : configuredUrl;
}

/** The number is generated while saving, so the form still holds a placeholder for new patients. */
export function getMedicalRecordNumber(
  identifiers: FormValues['identifiers'] | undefined,
  generatedIdentifiers: Record<string, string> | undefined,
) {
  const [fieldName, identifier] =
    Object.entries(identifiers ?? {}).find(
      ([, { identifierTypeUuid }]) => identifierTypeUuid === peruMedicalRecordPatientIdentifierTypeUuid,
    ) ?? [];

  if (!fieldName || !identifier) {
    return undefined;
  }

  return generatedIdentifiers?.[fieldName] ?? (identifier.autoGeneration ? undefined : identifier.identifierValue);
}
