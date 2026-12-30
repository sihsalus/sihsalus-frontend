import { estimatePatientBirthdateFromAge } from '@openmrs/esm-utils';

import type { EmergencyResponsiblePerson } from '../resources/patient-registration.resource';
import { getResponsibleType } from './emergency-intake-concepts';
import type { QuickRegistrationFormData } from './patient-search-registration.validation';

type ResponsibleFormData = Pick<QuickRegistrationFormData, 'companionAge' | 'companionName' | 'responsibleType'>;

const surnameParticles = new Set(['de', 'del', 'la', 'las', 'los', 'san', 'santa', 'y']);

/** Splits a name typed in a single field: with three or more parts, the last two are the surnames. */
export function splitFullName(fullName: string) {
  const parts: Array<string> = [];
  let pending = '';

  for (const word of fullName.trim().split(/\s+/)) {
    const part = pending ? `${pending} ${word}` : word;
    if (surnameParticles.has(word.toLocaleLowerCase())) {
      pending = part;
    } else {
      parts.push(part);
      pending = '';
    }
  }
  if (pending) {
    parts.push(pending);
  }

  const surnamesStart = Math.max(1, parts.length - 2);
  const [familyName, familyName2] = parts.slice(surnamesStart);

  return {
    givenName: parts.slice(0, surnamesStart).join(' '),
    ...(familyName ? { familyName } : {}),
    ...(familyName2 ? { familyName2 } : {}),
  };
}

function getResponsible(data: ResponsibleFormData) {
  // Someone can come with a patient who is able to answer, when nobody asks for the type.
  const type = getResponsibleType(data.responsibleType || 'companion');
  return data.companionName && type?.relationshipTypeUuid ? { ...type, name: data.companionName } : null;
}

export function buildEmergencyResponsiblePerson(data: ResponsibleFormData): EmergencyResponsiblePerson | null {
  const responsible = getResponsible(data);
  if (!responsible) {
    return null;
  }

  const birthdate = data.companionAge ? estimatePatientBirthdateFromAge(Number(data.companionAge)) : null;

  return {
    person: {
      names: [{ ...splitFullName(responsible.name), preferred: true }],
      gender: responsible.gender ?? 'U',
      ...(birthdate ? { birthdate, birthdateEstimated: true } : {}),
    },
    relationshipTypeUuid: responsible.relationshipTypeUuid,
  };
}

/** The same data as text, to keep it in the visit when the person cannot be saved. */
export function describeEmergencyResponsiblePerson(data: ResponsibleFormData) {
  const responsible = getResponsible(data);
  const age = data.companionAge ? `${data.companionAge} años` : '';

  return responsible ? `Responsable: ${[responsible.name, responsible.label, age].filter(Boolean).join(', ')}` : '';
}
