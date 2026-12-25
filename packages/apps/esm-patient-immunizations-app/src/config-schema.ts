import { Type } from '@openmrs/esm-framework';
import {
  defaultAmpathImmunizationFormPersistence,
  defaultUnknownEncounterRoleUuid,
} from './immunizations/ampath-form-immunization-config';
import { defaultFhirImmunizationConceptMappings } from './immunizations/fhir-immunization-config';
import {
  type FhirImmunizationConceptMappings,
  type ImmunizationSequenceDefinition,
} from './types/fhir-immunization-domain';

/**
 * NTS 246-MINSA/DGIESP-2026 (RM 561-2026), §§6.1.1, 6.2.2 and annexes 1 and 2.
 * Product UUIDs are the stable identities in SIHSALUS OCL 2026-06-30.
 * Ages, catch-up limits and intervals only inform and warn. Doses for special
 * populations or with a progressive rollout state their condition instead.
 * Doses use [1...9], boosters [11...19]; historical numbers are never rewritten.
 */
export const configSchema = {
  minsaReference: {
    _type: Type.Object,
    _description: 'Normative reference used to configure the Peru national immunization schedule.',
    _default: {
      nts: 'NTS N.° 246-MINSA/DGIESP-2026',
      approvedBy: 'RM 561-2026-MINSA',
      latestModification: 'RM 561-2026-MINSA',
      vaccineCount: 23,
      protectedDiseaseCount: 36,
      notes:
        'Hexavalent introduction depends on pentavalent/IPV stock exhaustion at national, regional and local levels; the first DPT booster changes in 2027. Special-population schedules require clinical confirmation.',
    },
  },
  immunizationConceptSet: {
    _type: Type.String,
    _default: 'CIEL:984',
    _description:
      'A UUID or concept mapping for the vaccine concept set. The default CIEL:984 is resolved through REST and should have all selectable vaccines as answers or set members.',
  },
  fhirConceptMappings: {
    _type: Type.Object,
    _description:
      'Concept mappings expected by the OpenMRS FHIR2 Immunization resource. These values must exist uniquely in the content package for FHIR reads/writes to work.',
    _default: defaultFhirImmunizationConceptMappings,
  },
  ampathFormPersistence: {
    _type: Type.Object,
    _description:
      'AMPATH form/encounter contract used by the custom vaccination UI to persist vaccine events as OpenMRS obs.',
    _default: defaultAmpathImmunizationFormPersistence,
  },
  unknownEncounterRoleUuid: {
    _type: Type.UUID,
    _default: defaultUnknownEncounterRoleUuid,
    _description:
      'UUID of the encounter role FHIR2 requires on vaccination encounters. It must equal the FHIR2 global property fhir2.administeringEncounterRoleUuid, which selects the administering encounter role and defaults to the "Unknown" role. FHIR2 only reads and writes Immunization resources whose vaccination encounter (ampathFormPersistence.encounterTypeUuid) has a provider with this role, so the frontend adds the current provider with this role before saving and offers to repair encounters that lack it.',
  },
  supplementalVaccines: {
    _type: Type.Array,
    _elements: {
      _type: Type.Object,
      uuid: {
        _type: Type.UUID,
        _description: 'Concept UUID for an additional MINSA vaccine/biologic not present in the base concept set.',
      },
      display: {
        _type: Type.String,
        _description: 'Display name for the additional vaccine/biologic.',
      },
      minsaCategory: {
        _type: Type.String,
        _description: 'MINSA population or operational category.',
      },
    },
    _description:
      'Additional MINSA 2026 vaccines/biologics configured locally while the OpenMRS concept set is updated.',
    _default: [
      {
        uuid: 'f0000180-0000-4000-8000-000000000180',
        display: 'Vacuna contra Virus Sincitial Respiratorio (VRS)',
        minsaCategory: 'Gestantes',
      },
      {
        uuid: 'f0000181-0000-4000-8000-000000000181',
        display: 'Nirsevimab',
        minsaCategory: 'Recién nacidos y lactantes',
      },
    ],
  },
  sequenceDefinitions: {
    _type: Type.Array,
    _elements: {
      _type: Type.Object,
      vaccineConceptUuid: {
        _type: Type.UUID,
        _description: 'The UUID of the individual vaccine concept',
      },
      equivalentVaccineUuids: {
        _type: Type.Array,
        _elements: { _type: Type.UUID },
        _description: 'Other vaccine concepts whose dose with the same number counts for this schedule.',
      },
      minIntervalInDays: {
        _type: Type.Number,
        _description: 'Shortest interval in days the norm accepts between two doses of this vaccine. A warning only.',
      },
      isLiveParenteral: {
        _type: Type.Boolean,
        _description:
          'Live parenteral vaccine: it is given the same day as the others of this kind or at least a month apart. A warning only.',
      },
      catchUpNote: {
        _type: Type.String,
        _description: 'Short catch-up guidance of the norm, shown under the dose while recording this vaccine.',
      },
      sequences: {
        _type: Type.Array,
        _elements: {
          _type: Type.Object,
          sequenceLabel: {
            _type: Type.String,
            _description: 'Name of the dose/booster/schedule.. This will be used as a translation key as well.',
          },
          sequenceNumber: {
            _type: Type.Number,
            _description:
              'The dose number in the vaccines. Convention for doses is [1...9] and for boosters is [11...19]',
          },
          intervalInDaysAfterPreviousDose: {
            _type: Type.Number,
            _description:
              'Days after the previous dose when this dose should be administered. Used to auto-suggest the next dose date. Omit for first doses or single-dose vaccines.',
          },
          minAgeInMonths: {
            _type: Type.Number,
            _description: 'Minimum age in completed calendar months; a warning, never an eligibility decision.',
          },
          minAgeInDays: {
            _type: Type.Number,
            _description:
              'Minimum recommended patient age in days for this dose according to configured MINSA schedule. Used for warnings, not hard blocking.',
          },
          maxAgeInDays: {
            _type: Type.Number,
            _description:
              'Maximum recommended patient age in days for this dose according to configured MINSA schedule. Used for warnings, not hard blocking.',
          },
          catchUpEndsAtMonths: {
            _type: Type.Number,
            _description:
              'Age in calendar months from which the norm no longer allows this dose, even as catch-up. A warning, never an eligibility decision.',
          },
          catchUpEndsAtDays: {
            _type: Type.Number,
            _description: 'Days added to catchUpEndsAtMonths, or the limit in days for doses of the newborn.',
          },
          allowedAgainFromMonths: {
            _type: Type.Number,
            _description:
              'Age in calendar months from which the norm gives this dose again after its catch-up limit, such as hepatitis B in unvaccinated people older than four months.',
          },
          yearlyUntilMonths: {
            _type: Type.Number,
            _description:
              'Marks a dose given once a year. The schedule by age lists one row per year from the minimum age until this age in months.',
          },
          condition: {
            _type: Type.String,
            _description:
              'Case in which the norm gives this dose. Without a record the schedule by age reports it as conditional, never as missing.',
          },
          minsaLabel: {
            _type: Type.String,
            _description: 'Human-readable MINSA schedule label for this dose.',
          },
          minsaPopulation: {
            _type: Type.String,
            _description: 'MINSA target population for this dose.',
          },
        },
      },
    },
    _description:
      'Doses/Schedules definitions for each vaccine configured if applicable. If not provided the vaccine would be treated as a vaccine without schedules',
    _default: [
      {
        vaccineConceptUuid: 'b328841a-7c35-4f39-8f64-be15ff33b7bf',
        catchUpNote: 'Desde 1 año, previo descarte de tuberculosis (PPD).',
        sequences: [
          {
            sequenceLabel: 'Dosis única',
            sequenceNumber: 1,
            minAgeInDays: 0,
            maxAgeInDays: 1,
            catchUpEndsAtMonths: 60,
            minsaLabel: 'Recién nacido; primeras 24 horas',
          },
        ],
      },
      {
        vaccineConceptUuid: '7a5c2fbc-6848-44c9-b9a2-f9a37fe17ae8',
        minIntervalInDays: 28,
        catchUpNote: 'Desde los 4 meses, sin esquema previo: 3 dosis (0, 1 y 6 meses).',
        sequences: [
          {
            sequenceLabel: '1ra Dosis',
            sequenceNumber: 1,
            minAgeInDays: 0,
            maxAgeInDays: 1,
            catchUpEndsAtDays: 8,
            allowedAgainFromMonths: 4,
            minsaLabel: 'Recién nacido; primeras 24 horas',
          },
          {
            sequenceLabel: '2da Dosis',
            sequenceNumber: 2,
          },
          {
            sequenceLabel: '3ra Dosis',
            sequenceNumber: 3,
          },
        ],
      },
      {
        vaccineConceptUuid: '41844230-91cc-5983-8c28-1275dda75b6f',
        minIntervalInDays: 28,
        sequences: [
          {
            sequenceLabel: '1ra Dosis',
            sequenceNumber: 1,
            minAgeInMonths: 2,
            catchUpEndsAtMonths: 84,
            minsaLabel: '2 meses',
          },
          {
            sequenceLabel: '2da Dosis',
            sequenceNumber: 2,
            minAgeInMonths: 4,
            catchUpEndsAtMonths: 84,
            minsaLabel: '4 meses',
          },
          {
            sequenceLabel: '3ra Dosis',
            sequenceNumber: 3,
            minAgeInMonths: 6,
            catchUpEndsAtMonths: 84,
            minsaLabel: '6 meses',
          },
        ],
      },
      {
        vaccineConceptUuid: '964748ed-787b-5629-9469-dd49e9243421',
        minIntervalInDays: 28,
        sequences: [
          {
            sequenceLabel: '1ra Dosis',
            sequenceNumber: 1,
            minAgeInMonths: 2,
            catchUpEndsAtMonths: 84,
            minsaLabel: '2 meses',
          },
          {
            sequenceLabel: '2da Dosis',
            sequenceNumber: 2,
            minAgeInMonths: 4,
            catchUpEndsAtMonths: 84,
            minsaLabel: '4 meses',
          },
          {
            sequenceLabel: '3ra Dosis',
            sequenceNumber: 3,
            minAgeInMonths: 6,
            catchUpEndsAtMonths: 84,
            minsaLabel: '6 meses',
          },
          {
            sequenceLabel: '1er Refuerzo',
            sequenceNumber: 11,
            minAgeInMonths: 18,
            catchUpEndsAtMonths: 84,
            minsaLabel: '18 meses',
          },
        ],
      },
      {
        vaccineConceptUuid: 'e1cb9975-7474-5d2c-ae81-0beb5235f26a',
        sequences: [
          {
            sequenceLabel: '2do Refuerzo',
            sequenceNumber: 12,
            minAgeInMonths: 48,
            catchUpEndsAtMonths: 60,
            minsaLabel: '4 años',
          },
        ],
      },
      {
        vaccineConceptUuid: '3789796f-95e7-5e34-b489-44ed27f4b521',
        minIntervalInDays: 28,
        sequences: [
          {
            sequenceLabel: '1ra Dosis',
            sequenceNumber: 1,
            minAgeInMonths: 2,
            catchUpEndsAtMonths: 8,
            catchUpEndsAtDays: 1,
            minsaLabel: '2 meses',
          },
          {
            sequenceLabel: '2da Dosis',
            sequenceNumber: 2,
            minAgeInMonths: 4,
            catchUpEndsAtMonths: 8,
            catchUpEndsAtDays: 1,
            minsaLabel: '4 meses',
          },
        ],
      },
      {
        vaccineConceptUuid: '308fe0e6-a6c9-54a9-b499-e01e53a42b5c',
        minIntervalInDays: 28,
        catchUpNote: 'Sin dosis previas: 2 dosis de 1 a 2 años; 1 dosis de 3 a 4 años.',
        sequences: [
          {
            sequenceLabel: '1ra Dosis',
            sequenceNumber: 1,
            minAgeInMonths: 2,
            catchUpEndsAtMonths: 60,
            allowedAgainFromMonths: 720,
            minsaLabel: '2 meses',
          },
          {
            sequenceLabel: '2da Dosis',
            sequenceNumber: 2,
            minAgeInMonths: 4,
            catchUpEndsAtMonths: 60,
            minsaLabel: '4 meses',
          },
          {
            sequenceLabel: '3ra Dosis',
            sequenceNumber: 3,
            minAgeInMonths: 12,
            catchUpEndsAtMonths: 60,
            minsaLabel: '12 meses',
          },
        ],
      },
      {
        vaccineConceptUuid: '5c56c39a-8003-5944-ace3-f0cbdcb68c08',
        minIntervalInDays: 28,
        catchUpNote: 'Desde los 3 años se usa la presentación de adulto.',
        sequences: [
          {
            sequenceLabel: '1ra Dosis',
            sequenceNumber: 1,
            minAgeInMonths: 6,
            catchUpEndsAtMonths: 12,
            minsaLabel: '6 meses',
          },
          {
            sequenceLabel: '2da Dosis',
            sequenceNumber: 2,
            minAgeInMonths: 7,
            catchUpEndsAtMonths: 12,
            minsaLabel: '7 meses',
          },
          {
            sequenceLabel: 'Dosis anual',
            sequenceNumber: 3,
            minAgeInMonths: 12,
            catchUpEndsAtMonths: 36,
            yearlyUntilMonths: 36,
            minsaLabel: '1 y 2 años',
          },
        ],
      },
      {
        vaccineConceptUuid: '95d3c8f4-c66b-52b6-9bf7-9a55d9db0e90',
        sequences: [
          {
            sequenceLabel: 'Dosis anual',
            sequenceNumber: 1,
            minAgeInMonths: 36,
            yearlyUntilMonths: 60,
            minsaLabel: 'Desde los 3 años',
          },
        ],
      },
      {
        vaccineConceptUuid: 'f709d361-8e2a-5253-bd17-7bd34577aeea',
        minIntervalInDays: 28,
        isLiveParenteral: true,
        sequences: [
          {
            sequenceLabel: '1ra Dosis',
            sequenceNumber: 1,
            minAgeInMonths: 12,
            catchUpEndsAtMonths: 60,
            minsaLabel: '12 meses',
          },
          {
            sequenceLabel: '2da Dosis',
            sequenceNumber: 2,
            minAgeInMonths: 18,
            catchUpEndsAtMonths: 60,
            minsaLabel: '18 meses',
          },
        ],
      },
      {
        vaccineConceptUuid: 'e030f07e-e5d0-519e-b65e-12e31776b3e0',
        minIntervalInDays: 28,
        isLiveParenteral: true,
        sequences: [],
      },
      {
        vaccineConceptUuid: '9f33fb25-b37e-545e-946d-202295c42ab0',
        minIntervalInDays: 28,
        isLiveParenteral: true,
        sequences: [
          {
            sequenceLabel: '1ra Dosis',
            sequenceNumber: 1,
            minAgeInMonths: 12,
            catchUpEndsAtMonths: 60,
            minsaLabel: '12 meses',
          },
          {
            sequenceLabel: '2da Dosis',
            sequenceNumber: 2,
            minAgeInMonths: 24,
            catchUpEndsAtMonths: 60,
            condition: 'Incorporación progresiva',
            minsaLabel: '2 años',
          },
        ],
      },
      {
        vaccineConceptUuid: 'e4be0faa-d28b-4cbc-9af3-ffac7133341a',
        isLiveParenteral: true,
        sequences: [
          {
            sequenceLabel: 'Dosis única',
            sequenceNumber: 1,
            minAgeInMonths: 15,
            catchUpEndsAtMonths: 720,
            minsaLabel: '15 meses',
          },
        ],
      },
      {
        vaccineConceptUuid: '5b80bbc7-f7da-566e-9790-64b3e33794c7',
        sequences: [
          {
            sequenceLabel: 'Dosis única',
            sequenceNumber: 1,
            minAgeInMonths: 15,
            catchUpEndsAtMonths: 60,
            minsaLabel: '15 meses',
          },
        ],
      },
      {
        vaccineConceptUuid: '80d59cb9-0eb6-5e14-93fe-dbf4867cad7d',
        minIntervalInDays: 180,
        sequences: [
          {
            sequenceLabel: '1er Refuerzo',
            sequenceNumber: 11,
            minAgeInMonths: 18,
            catchUpEndsAtMonths: 84,
            minsaLabel: '18 meses',
          },
          {
            sequenceLabel: '2do Refuerzo',
            sequenceNumber: 12,
            minAgeInMonths: 48,
            catchUpEndsAtMonths: 84,
            minsaLabel: '4 años',
          },
        ],
      },
      {
        vaccineConceptUuid: '857f54d2-46a0-45a1-b113-d37ad7031baa',
        equivalentVaccineUuids: ['ee7f0ccd-0691-4f21-bc41-ace6e3a262d0'],
        catchUpNote: 'Con VIH: 3 dosis (0, 2 y 8 meses).',
        sequences: [
          {
            sequenceLabel: 'Dosis única',
            sequenceNumber: 1,
            minAgeInMonths: 108,
            catchUpEndsAtMonths: 228,
            minsaLabel: '9 años',
          },
        ],
      },
      {
        vaccineConceptUuid: 'f0000181-0000-4000-8000-000000000181',
        catchUpNote: '50 mg si pesa menos de 5 kg; 100 mg desde 5 kg.',
        sequences: [
          {
            sequenceLabel: 'Dosis única',
            sequenceNumber: 1,
            minAgeInDays: 0,
            catchUpEndsAtMonths: 6,
            condition: 'Nacimiento de abril a setiembre, madre sin vacuna contra VRS',
            minsaLabel: 'Recién nacido',
          },
        ],
      },
    ],
  },
};

export interface ImmunizationConfigObject {
  minsaReference?: {
    nts: string;
    approvedBy: string;
    latestModification: string;
    vaccineCount: number;
    protectedDiseaseCount: number;
    notes?: string;
  };
  immunizationConceptSet: string;
  fhirConceptMappings: Partial<FhirImmunizationConceptMappings>;
  unknownEncounterRoleUuid?: string;
  ampathFormPersistence?: {
    enabled: boolean;
    encounterTypeUuid: string;
    encounterRoleUuid: string;
    formName: string;
    formVersion: string;
    /** Only these verified historical Form versions stored administration in encounterDatetime. */
    encounterDateAdministrationFormVersions?: string[];
    /** Optional persisted REST Form UUID; still verified against name, version and publication. */
    formUuid?: string;
    concepts: {
      vaccineUuid: string;
      vaccinationDate: string;
      doseNumber: string;
      manufacturer: string;
      lotNumber: string;
      expirationDate: string;
      note: string;
      nextDoseDate: string;
      status: string;
      statusReason: string;
      programContext: string;
    };
  };
  supplementalVaccines?: Array<{
    uuid: string;
    display: string;
    minsaCategory?: string;
  }>;
  sequenceDefinitions: Array<ImmunizationSequenceDefinition>;
}
