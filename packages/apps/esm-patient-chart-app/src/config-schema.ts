import { Type } from '@openmrs/esm-framework';
import {
  ACCREDITATION_CHECKED_AT_PERSON_ATTRIBUTE_TYPE_UUID,
  ACCREDITATION_STATUS_PERSON_ATTRIBUTE_TYPE_UUID,
  FINANCIADOR_VISIT_ATTRIBUTE_TYPE_UUID,
  INSURANCE_CODE_PERSON_ATTRIBUTE_TYPE_UUID,
  INSURANCE_NUMBER_VISIT_ATTRIBUTE_TYPE_UUID,
  INSURANCE_TYPE_PERSON_ATTRIBUTE_TYPE_UUID,
  SIS_ACCREDITATION_CHECKED_AT_VISIT_ATTRIBUTE_TYPE_UUID,
  SIS_ACCREDITATION_STATUS_VISIT_ATTRIBUTE_TYPE_UUID,
  SIS_TEMPORARY_AFFILIATION_PATIENT_IDENTIFIER_TYPE_UUID,
} from '@openmrs/esm-patient-common-lib';

const canonicalCoverageVisitAttributeTypes = [
  {
    uuid: FINANCIADOR_VISIT_ATTRIBUTE_TYPE_UUID,
    required: false,
    displayInThePatientBanner: false,
  },
  {
    uuid: INSURANCE_NUMBER_VISIT_ATTRIBUTE_TYPE_UUID,
    required: false,
    displayInThePatientBanner: false,
  },
  {
    uuid: SIS_ACCREDITATION_STATUS_VISIT_ATTRIBUTE_TYPE_UUID,
    required: false,
    displayInThePatientBanner: false,
  },
  {
    uuid: SIS_ACCREDITATION_CHECKED_AT_VISIT_ATTRIBUTE_TYPE_UUID,
    required: false,
    displayInThePatientBanner: false,
  },
] as const;

const canonicalCoveragePersonAttributeMappings = [
  {
    personAttributeTypeUuid: INSURANCE_TYPE_PERSON_ATTRIBUTE_TYPE_UUID,
    visitAttributeTypeUuid: FINANCIADOR_VISIT_ATTRIBUTE_TYPE_UUID,
  },
  {
    personAttributeTypeUuid: INSURANCE_CODE_PERSON_ATTRIBUTE_TYPE_UUID,
    visitAttributeTypeUuid: INSURANCE_NUMBER_VISIT_ATTRIBUTE_TYPE_UUID,
  },
  {
    personAttributeTypeUuid: ACCREDITATION_STATUS_PERSON_ATTRIBUTE_TYPE_UUID,
    visitAttributeTypeUuid: SIS_ACCREDITATION_STATUS_VISIT_ATTRIBUTE_TYPE_UUID,
  },
  {
    personAttributeTypeUuid: ACCREDITATION_CHECKED_AT_PERSON_ATTRIBUTE_TYPE_UUID,
    visitAttributeTypeUuid: SIS_ACCREDITATION_CHECKED_AT_VISIT_ATTRIBUTE_TYPE_UUID,
  },
] as const;

export const esmPatientChartSchema = {
  clinicalSearchEnabled: {
    _type: Type.Boolean,
    _default: false,
    _description:
      'Enable the chart-wide clinical search after all visible clinical sources have been indexed and validated.',
  },
  defaultFacilityUrl: {
    _type: Type.String,
    _default: '',
    _description: 'Custom URL to load default facility if it is not in the session',
  },
  disableChangingVisitLocation: {
    _type: Type.Boolean,
    _description: 'Whether the visit location field in the Start Visit form should be view-only.',
    _default: false,
  },
  disableEmptyTabs: {
    _type: Type.Boolean,
    _default: false,
    _description: 'Disable notes/tests/medications/encounters tabs when empty',
  },
  encounterEditableDuration: {
    _type: Type.Number,
    _default: 0,
    _description:
      'The number of minutes an encounter is editable after it is created. 0 means the encounter is editable forever.',
  },
  encounterEditableDurationOverridePrivileges: {
    _type: Type.Array,
    _elements: {
      _type: Type.String,
    },
    _default: [],
    _description: 'Privileges that allow editing encounters after the editable duration has expired.',
  },
  freeTextFieldConceptUuid: {
    _default: '5622AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
    _type: Type.ConceptUuid,
  },
  logo: {
    alt: {
      _type: Type.String,
      _default: 'Logo',
      _description: 'Alt text, shown on hover',
    },
    name: {
      _type: Type.String,
      _default: '',
      _description: 'The organization name displayed when image is absent',
    },
    src: {
      _type: Type.String,
      _default: '',
      _description: 'A path or URL to an image. Defaults to the OpenMRS SVG sprite.',
    },
  },
  notesConceptUuids: {
    _type: Type.Array,
    _default: ['162169AAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'],
  },
  diagnosisTypeConceptMap: {
    _type: Type.Object,
    _description: 'Concept UUID to diagnosis type mapping used when rendering visit diagnosis summaries.',
    _default: {
      '4f59cf03-f888-4d34-a5dc-f24269b1945d': 'presuntivo',
      '2c60a8f6-1787-41be-8434-30ebeb5656ff': 'definitivo',
      '6f653861-8469-4dfa-a0b5-2804f1cfc527': 'repetitivo',
    },
  },
  numberOfVisitsToLoad: {
    _type: Type.Number,
    _description: 'The number of visits to load initially in the Visits Summary tab. Defaults to 5',
    _default: 5,
  },
  obsConceptUuidsToHide: {
    _type: Type.Array,
    _elements: {
      _type: Type.ConceptUuid,
    },
    _description:
      'An array of concept UUIDs. If an observation has a concept UUID that matches any of the ones in this array, it will be hidden from the observations list in the Encounters summary table.',
    _default: [],
  },
  companionVisitAttributeTypeUuid: {
    _type: Type.UUID,
    _description:
      'Visit attribute type that stores the Person UUID selected as companion for one specific consultation.',
    _default: '710da0b9-e15f-47f0-827a-e97f1937c81d',
  },
  appointmentVisitAttributeTypeUuid: {
    _type: Type.UUID,
    _description:
      'Visit attribute type used to link a visit to each appointment that shares it. Must match the same setting of the appointments, service queues and outpatient care apps.',
    _default: '193508ab-20c6-5291-9f23-0257335eaabd',
  },
  offlineVisitTypeUuid: {
    _type: Type.UUID,
    _description: 'The UUID of the visit type to be used for the automatically created offline visits.',
    _default: 'a22733fa-3501-4020-a520-da024eeff088',
  },
  visitPersistenceTokenAttributeTypeUuid: {
    _type: Type.UUID,
    _description:
      'Visit attribute type used to persist a per-attempt idempotency token and reconcile ambiguous visit creation responses.',
    _default: 'eb8b793b-f259-451d-9c09-53aa0ffd0d3f',
  },
  sisTemporaryAffiliationPatientIdentifierTypeUuid: {
    _type: Type.PatientIdentifierTypeUuid,
    _description:
      'Patient identifier type whose E-######## value may also be used as the insurance number, exclusively for SIS coverage.',
    _default: SIS_TEMPORARY_AFFILIATION_PATIENT_IDENTIFIER_TYPE_UUID,
  },
  restrictByVisitLocationTag: {
    _type: Type.Boolean,
    _description:
      'On the start visit form, whether to restrict the visit location to locations with the Visit Location tag',
    _default: true,
  },
  visitLocationTag: {
    _type: Type.String,
    _description: 'Location tag used to load selectable locations in the start visit form.',
    _default: 'Visit Location',
  },
  showAllEncountersTab: {
    _type: Type.Boolean,
    _description: 'Shows the All Encounters Tab of Patient Visits section in Patient Chart',
    _default: true,
  },
  showExtraVisitAttributesSlot: {
    _type: Type.Boolean,
    _description:
      'Whether on start visit form should handle submission of the extra visit attributes from the extra visit attributes slot',
    _default: false,
  },
  showRecommendedVisitTypeTab: {
    _type: Type.Boolean,
    _description: 'Whether start visit form should display recommended visit type tab. Requires `visitTypeResourceUrl`',
    _default: false,
  },
  showServiceQueueFields: {
    _type: Type.Boolean,
    _description: 'Whether start visit form should display service queue fields`',
    _default: false,
  },
  showUpcomingAppointments: {
    _type: Type.Boolean,
    _description: 'Whether start visit form should display upcoming appointments',
    _default: true,
  },
  tileDefinitions: {
    _type: Type.Array,
    _default: [
      {
        title: 'Weight and Height',
        columns: [
          {
            title: 'Weight',
            concept: '5089AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
            encounterType: '67a71486-1a54-468f-ac3e-7091a9a79584',
            hasSummary: true,
          },
          {
            title: 'Height',
            concept: '5090AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
            encounterType: '67a71486-1a54-468f-ac3e-7091a9a79584',
            hasSummary: true,
          },
        ],
      },
    ],
    _description: 'Definitions for clinical summary tiles with their concepts and encounter types',
  },
  requireActiveVisitForEncounterTile: {
    _type: Type.Boolean,
    _description: 'Whether to require an active visit for the encounter tile',
    _default: true,
  },
  drugOrderTypeUUID: {
    _type: Type.UUID,
    _description: "UUID for the 'Drug' order type to fetch medications",
    _default: '131168f4-15f5-102d-96e4-000c29c2a5d7',
  },
  visitAttributeTypes: {
    _type: Type.Array,
    _description: 'List of visit attribute types shown when filling the visit form',
    _elements: {
      uuid: {
        _type: Type.UUID,
        _description: 'UUID of the visit attribute type',
      },
      required: {
        _type: Type.Boolean,
        _description: 'Whether the attribute type field is required or not',
        _default: false,
      },
      displayInThePatientBanner: {
        _type: Type.Boolean,
        _description: "Whether we should show this visit attribute's value in the patient banner",
        _default: true,
      },
    },
    _default: [
      ...canonicalCoverageVisitAttributeTypes,
      {
        uuid: '9b640334-69e7-49a8-bc8d-1a379742f2f1',
        required: false,
        displayInThePatientBanner: false,
      },
    ],
  },
  visitTypeEligibilityRules: {
    _type: Type.Array,
    _description:
      'Rules that relate visit locations, visit types and patient genders in the add-patient-to-queue workflow.',
    _elements: {
      locationUuid: {
        _type: Type.UUID,
        _description: 'Visit location for which this rule applies.',
      },
      visitTypeUuids: {
        _type: Type.Array,
        _elements: {
          _type: Type.UUID,
        },
        _default: [],
        _description: 'Visit types available at this location.',
      },
      allowedGenders: {
        _type: Type.Array,
        _elements: {
          _type: Type.String,
        },
        _default: [],
        _description: 'Optional accepted patient genders. An empty list accepts every gender.',
      },
    },
    _default: [],
  },
  defaultVisitAttributesFromPatientAddress: {
    _type: Type.Array,
    _description:
      'Mappings used to prefill visit attributes from patient addresses when starting a visit. Values remain editable in the form.',
    _elements: {
      visitAttributeTypeUuid: {
        _type: Type.UUID,
        _description: 'UUID of the visit attribute type used as target',
      },
      addressKind: {
        _type: Type.String,
        _description: 'Patient address to use as source. Supported values: residence, birth.',
        _default: 'residence',
      },
      addressFields: {
        _type: Type.Array,
        _description:
          'Address fields to concatenate for the visit attribute value, ordered from more specific to broader.',
        _elements: {
          _type: Type.String,
        },
        _default: [],
      },
      separator: {
        _type: Type.String,
        _description: 'Separator used to join address field values.',
        _default: ', ',
      },
    },
    _default: [
      {
        visitAttributeTypeUuid: '9b640334-69e7-49a8-bc8d-1a379742f2f1',
        addressKind: 'residence',
        addressFields: ['cityVillage', 'countyDistrict', 'stateProvince', 'address1', 'country'],
        separator: ', ',
      },
    ],
  },
  defaultVisitAttributesFromPersonAttributes: {
    _type: Type.Array,
    _description:
      'Mappings used to prefill visit attributes from patient person attributes when starting a visit. Values remain editable in the form.',
    _elements: {
      personAttributeTypeUuid: {
        _type: Type.UUID,
        _description: 'UUID of the person attribute type used as source',
      },
      visitAttributeTypeUuid: {
        _type: Type.UUID,
        _description: 'UUID of the visit attribute type used as target',
      },
    },
    _default: canonicalCoveragePersonAttributeMappings,
  },
  visitDiagnosisConceptUuid: {
    _default: '159947AAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
    _type: Type.ConceptUuid,
  },
  visitTypeResourceUrl: {
    _type: Type.String,
    _default: '/etl-latest/etl/patient/',
    _description: 'Custom URL to load resources required for showing recommended visit types',
  },
  trueConceptUuid: {
    _type: Type.String,
    _description: 'Default concept uuid for true in forms',
    _default: 'cf82933b-3f3f-45e7-a5ab-5d31aaee3da3',
  },
  falseConceptUuid: {
    _type: Type.String,
    _description: 'Default concept uuid for false in forms',
    _default: '488b58ff-64f5-4f8a-8979-fa79940b1594',
  },
  otherConceptUuid: {
    _type: Type.String,
    _description: 'Default concept uuid for other in forms',
    _default: '5622AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
  },
};

export interface ChartConfig {
  defaultFacilityUrl: string;
  disableChangingVisitLocation: boolean;
  disableEmptyTabs: boolean;
  encounterEditableDuration: number;
  encounterEditableDurationOverridePrivileges: Array<string>;
  freeTextFieldConceptUuid: string;
  logo: {
    alt: string;
    name: string;
    src: string;
  };
  notesConceptUuids: string[];
  diagnosisTypeConceptMap: Record<string, 'presuntivo' | 'definitivo' | 'repetitivo'>;
  numberOfVisitsToLoad: number;
  offlineVisitTypeUuid: string;
  appointmentVisitAttributeTypeUuid: string;
  companionVisitAttributeTypeUuid: string;
  visitPersistenceTokenAttributeTypeUuid: string;
  sisTemporaryAffiliationPatientIdentifierTypeUuid: string;
  restrictByVisitLocationTag: boolean;
  visitLocationTag: string;
  showAllEncountersTab: boolean;
  showExtraVisitAttributesSlot: boolean;
  showRecommendedVisitTypeTab: boolean;
  showServiceQueueFields: boolean; // used by extension from esm-service-queues-app
  showUpcomingAppointments: boolean; // used by extension from esm-appointments-app
  tileDefinitions: Array<{
    title: string;
    columns: Array<{
      title: string;
      concept: string;
      encounterType: string;
      hasSummary?: boolean;
    }>;
  }>;
  visitTypeResourceUrl: string;
  visitTypeEligibilityRules: Array<VisitTypeEligibilityRule>;
  visitAttributeTypes: Array<{
    displayInThePatientBanner: boolean;
    required: boolean;
    showWhenExpression?: string;
    uuid: string;
  }>;
  defaultVisitAttributesFromPersonAttributes: Array<{
    personAttributeTypeUuid: string;
    visitAttributeTypeUuid: string;
  }>;
  defaultVisitAttributesFromPatientAddress: Array<{
    visitAttributeTypeUuid: string;
    addressKind?: 'residence' | 'birth' | string;
    addressFields?: Array<string>;
    separator?: string;
  }>;
  visitDiagnosisConceptUuid: string;
  requireActiveVisitForEncounterTile: boolean;
  trueConceptUuid: string;
  falseConceptUuid: string;
  otherConceptUuid: string;
  drugOrderTypeUUID: string;
}

export interface VisitTypeEligibilityRule {
  locationUuid: string;
  visitTypeUuids: Array<string>;
  allowedGenders?: Array<string>;
}

/**
 * The coverage UUIDs are an installation contract shared with Active Visits
 * and FUA. Generic array overrides may add presentation fields, but cannot
 * remove the four canonical coverage attributes from Start/Edit Visit.
 */
export function resolveCanonicalCoverageVisitAttributeTypes(
  configuredTypes: ChartConfig['visitAttributeTypes'] = [],
): ChartConfig['visitAttributeTypes'] {
  const resolvedTypes = [...configuredTypes];
  for (const canonicalType of canonicalCoverageVisitAttributeTypes) {
    if (!resolvedTypes.some(({ uuid }) => uuid === canonicalType.uuid)) {
      resolvedTypes.push({ ...canonicalType });
    }
  }
  return resolvedTypes;
}

/**
 * Canonical person-to-visit coverage mappings always win over an isolated
 * Chart override. Unrelated custom mappings remain configurable.
 */
export function resolveCanonicalCoveragePersonAttributeMappings(
  configuredMappings: ChartConfig['defaultVisitAttributesFromPersonAttributes'] = [],
): ChartConfig['defaultVisitAttributesFromPersonAttributes'] {
  const canonicalSources = new Set<string>(
    canonicalCoveragePersonAttributeMappings.map(({ personAttributeTypeUuid }) => personAttributeTypeUuid),
  );
  const canonicalTargets = new Set<string>(
    canonicalCoveragePersonAttributeMappings.map(({ visitAttributeTypeUuid }) => visitAttributeTypeUuid),
  );
  const customMappings = configuredMappings.filter(
    ({ personAttributeTypeUuid, visitAttributeTypeUuid }) =>
      !canonicalSources.has(personAttributeTypeUuid) && !canonicalTargets.has(visitAttributeTypeUuid),
  );

  return [
    ...canonicalCoveragePersonAttributeMappings.map((mapping) => ({
      ...mapping,
    })),
    ...customMappings,
  ];
}
