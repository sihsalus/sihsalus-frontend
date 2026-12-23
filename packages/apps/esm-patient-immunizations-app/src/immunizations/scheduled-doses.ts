import type { ImmunizationSequenceDefinition } from '../types/fhir-immunization-domain';
import type { ImmunizationGrouped } from '../types';

const DAYS_PER_MONTH = 30.4375;

export type ScheduledDoseStatus = 'recorded' | 'notRecorded' | 'upcoming';

export interface ScheduledDose {
  key: string;
  vaccineName: string;
  doseLabel: string;
  ageInDays: number;
  ageInMonths?: number;
  status: ScheduledDoseStatus;
}

/**
 * Lists the configured doses that have a recommended age. A dose without a
 * record is reported as such, never as missed: it may have been given elsewhere.
 */
export function buildScheduledDoses(
  definitions: Array<ImmunizationSequenceDefinition>,
  vaccineNames: Map<string, string>,
  immunizations: Array<ImmunizationGrouped>,
  patientAgeInDays: number,
): Array<ScheduledDose> {
  return definitions
    .flatMap((definition) => {
      const vaccineName = vaccineNames.get(definition.vaccineConceptUuid);
      if (!vaccineName) {
        return [];
      }
      const recorded = new Set(
        immunizations
          .find(({ vaccineUuid }) => vaccineUuid === definition.vaccineConceptUuid)
          ?.existingDoses.map(({ doseNumber }) => Number(doseNumber)) ?? [],
      );

      return definition.sequences.flatMap((sequence) => {
        const ageInDays =
          sequence.minAgeInDays ??
          (sequence.minAgeInMonths === undefined ? undefined : sequence.minAgeInMonths * DAYS_PER_MONTH);
        if (ageInDays === undefined) {
          return [];
        }
        const status: ScheduledDoseStatus = recorded.has(sequence.sequenceNumber)
          ? 'recorded'
          : patientAgeInDays >= Math.floor(ageInDays)
            ? 'notRecorded'
            : 'upcoming';

        return [
          {
            key: `${definition.vaccineConceptUuid}-${sequence.sequenceNumber}`,
            vaccineName,
            doseLabel: sequence.sequenceLabel,
            ageInDays,
            ageInMonths: sequence.minAgeInMonths,
            status,
          },
        ];
      });
    })
    .sort((a, b) => a.ageInDays - b.ageInDays || a.vaccineName.localeCompare(b.vaccineName));
}
