import { Type, validator, validators } from '@openmrs/esm-framework';

import { defaultSisOnlineVerificationUrl, personAttributeValueMaxLength } from './constants';
import { peruSisProductConceptUuid } from './patient-registration/peru-registration-config';

export interface SectionDefinition {
  id: string;
  name?: string;
  fields: Array<string>;
}

export interface FieldDefinition {
  id: string;
  type: string;
  inputType?: 'date';
  label?: string;
  uuid: string;
  placeholder?: string;
  defaultValue?: string;
  readOnlyOnCreate?: boolean;
  allowFutureDates?: boolean;
  allowPastDates?: boolean;
  showHeading: boolean;
  validation?: {
    required: boolean;
    matches?: string;
    maxLength?: number;
  };
  locationTag?: string;
  answerConceptSetUuid?: string;
  answerConceptCodeSource?: string;
  customConceptAnswers?: Array<CustomConceptAnswer>;
  codedInputType?: 'select' | 'radio';
  searchable?: boolean;
  showIf?: {
    foreignIdentifierPresent?: boolean;
  };
}

export interface CustomConceptAnswer {
  uuid: string;
  label?: string;
  code?: string;
  color?: string;
}

export interface Gender {
  label?: string;
  value: string;
}

export interface BulkPatientImportConfig {
  enabled: boolean;
  approvedFileSha256: string;
  approvedBuildSha: string;
  approvedOrigin: string;
  approvalExpiresAt: string;
  approvedUserUuid: string;
  approvedLocationUuid: string;
  domicilioTarget: '' | 'address4' | 'cityVillage';
  maxRows: number;
}

export interface RegistrationConfig {
  sections: Array<string>;
  sectionDefinitions: Array<SectionDefinition>;
  fieldDefinitions: Array<FieldDefinition>;
  fieldConfigurations: {
    causeOfDeath: {
      conceptUuid: string;
      required?: boolean;
    };
    name: {
      displayMiddleName: boolean;
      allowUnidentifiedPatients: boolean;
      defaultUnknownGivenName: string;
      defaultUnknownFamilyName: string;
      defaultUnknownFamilyName2: string;
      unidentifiedPatientAttributeTypeUuid: string;
      unidentifiedPatientAttributeValue?: string;
      displayCapturePhoto: boolean;
      displayReverseFieldOrder: boolean;
      requireFamilyName2: boolean;
    };
    gender: Array<Gender>;
    address: {
      useAddressHierarchy: {
        enabled: boolean;
        useQuickSearch: boolean;
        searchAddressByLevel: boolean;
      };
    };
    dateOfBirth: {
      allowEstimatedDateOfBirth: boolean;
      useEstimatedDateOfBirth: {
        enabled: boolean;
        dayOfMonth: number;
        month: number;
      };
    };
    phone: {
      personAttributeUuid: string;
      placeholder?: string;
      validation?: {
        required: boolean;
        matches?: string;
      };
    };
  };
  relationshipOptions?: {
    minorResponsibleRelationshipTypes?: Array<string>;
    companionRelationshipType?: string;
  };
  links: {
    submitButton: string;
  };
  defaultPatientIdentifierTypes: Array<string>;
  hiddenPatientIdentifierTypeUuids: Array<string>;
  registrationObs: {
    encounterTypeUuid: string | null;
    encounterProviderRoleUuid: string;
    registrationFormUuid: string | null;
  };
  freeTextFieldConceptUuid: string;
  sisVerification: {
    onlineVerificationUrl?: string;
    productConceptUuid: string;
  };
  bulkPatientImport: BulkPatientImportConfig;
}

export const builtInSections: Array<SectionDefinition> = [
  {
    id: 'demographics',
    name: 'Basic Info',
    fields: ['name', 'gender', 'dob', 'id'],
  },
  { id: 'contact', name: 'Contact Details', fields: ['address', 'phone'] },
  { id: 'death', name: 'Death Info', fields: ['dateAndTimeOfDeath', 'causeOfDeath'] },
  { id: 'relationships', name: 'Relationships', fields: [] },
];

// These fields are handled specially in field.component.tsx
export const builtInFields = [
  'reniecLookup',
  'sisLookup',
  'minsaLookup',
  'name',
  'gender',
  'dob',
  'id',
  'address',
  'birthAddress',
  'phone',
  'causeOfDeath',
  'dateAndTimeOfDeath',
] as const;

const sha256Pattern = /^[0-9a-f]{64}$/;
const gitShaPattern = /^[0-9a-f]{40}$/;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isCanonicalWebOrigin(value: string): boolean {
  try {
    const url = new URL(value);
    return (url.protocol === 'https:' || url.protocol === 'http:') && value === url.origin;
  } catch {
    return false;
  }
}

export function isCanonicalUtcInstant(value: string): boolean {
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString() === value;
}

export const esmPatientRegistrationSchema = {
  bulkPatientImport: {
    enabled: {
      _type: Type.Boolean,
      _default: false,
      _description: 'Enables the one-time bulk patient import only when every approval constraint is configured.',
    },
    approvedFileSha256: {
      _type: Type.String,
      _default: '',
      _description: 'Lowercase SHA-256 digest of the only Excel file approved for import.',
      _validators: [
        validator(
          (value: string) => value === '' || sha256Pattern.test(value),
          'must be 64 lowercase hexadecimal characters',
        ),
      ],
    },
    approvedBuildSha: {
      _type: Type.String,
      _default: '',
      _description: 'Lowercase 40-character Git commit SHA of the only frontend build approved to run the import.',
      _validators: [
        validator(
          (value: string) => value === '' || gitShaPattern.test(value),
          'must be 40 lowercase hexadecimal characters',
        ),
      ],
    },
    approvedOrigin: {
      _type: Type.String,
      _default: '',
      _description: 'Exact HTTP(S) origin on which the import is approved to run, without a trailing slash or path.',
      _validators: [
        validator((value: string) => value === '' || isCanonicalWebOrigin(value), 'must be a canonical HTTP(S) origin'),
      ],
    },
    approvalExpiresAt: {
      _type: Type.String,
      _default: '',
      _description: 'Canonical UTC instant after which the one-time import approval is no longer valid.',
      _validators: [
        validator(
          (value: string) => value === '' || isCanonicalUtcInstant(value),
          'must be a canonical ISO-8601 UTC instant',
        ),
      ],
    },
    approvedUserUuid: {
      _type: Type.String,
      _default: '',
      _description: 'UUID of the only user approved to run the import.',
      _validators: [validator((value: string) => value === '' || uuidPattern.test(value), 'must be a valid UUID')],
    },
    approvedLocationUuid: {
      _type: Type.String,
      _default: '',
      _description: 'UUID of the only session location approved for the import.',
      _validators: [validator((value: string) => value === '' || uuidPattern.test(value), 'must be a valid UUID')],
    },
    domicilioTarget: {
      _type: Type.String,
      _default: '',
      _description: 'Explicit OpenMRS address field represented by the source DOMICILIO column.',
      _validators: [validators.oneOf(['', 'address4', 'cityVillage'])],
    },
    maxRows: {
      _type: Type.Number,
      _default: 250,
      _description:
        'Maximum number of non-empty data rows accepted per import file. The padron is loaded in batches of this size; raising it increases the number of sequential patient writes a single run performs.',
      _validators: [
        validator(
          (value: number) => Number.isInteger(value) && value >= 1 && value <= 5000,
          'must be an integer between 1 and 5000',
        ),
      ],
    },
  },
  sections: {
    _type: Type.Array,
    _default: ['demographics', 'contact', 'relationships'],
    _description: `An array of strings which are the keys from 'sectionDefinitions' or any of the following built-in sections: '${builtInSections
      .map((s) => s.id)
      .join("', '")}'.`,
    _elements: {
      _type: Type.String,
    },
  },
  sectionDefinitions: {
    _type: Type.Array,
    _elements: {
      id: {
        _type: Type.String,
        _description: `How this section will be referred to in the \`sections\` configuration. To override a built-in section, use that section's id. The built in section ids are '${builtInSections
          .map((s) => s.id)
          .join("', '")}'.`,
      },
      name: {
        _type: Type.String,
        _description: 'The title to display at the top of the section.',
      },
      fields: {
        _type: Type.Array,
        _default: [],
        _description: `The parts to include in the section. Can be any of the following built-in fields: ${builtInFields.join(
          ', ',
        )}. Can also be an id from an object in the \`fieldDefinitions\` array, which you can use to define custom fields.`,
        _elements: { _type: Type.String },
      },
    },
    _default: [],
  },
  fieldDefinitions: {
    _type: Type.Array,
    _elements: {
      id: {
        _type: Type.String,
        _description:
          'How this field will be referred to in the `fields` element of the `sectionDefinitions` configuration.',
      },
      type: {
        _type: Type.String,
        _description: "How this field's data will be stored—a person attribute or an obs.",
        _validators: [validators.oneOf(['person attribute', 'obs'])],
      },
      inputType: {
        _type: Type.String,
        _default: null,
        _description:
          'Optional UI input type override for fields stored as strings. Currently supports `date` for date-only values.',
        _validators: [validators.oneOf(['date'])],
      },
      uuid: {
        _type: Type.UUID,
        _description: "Person attribute type UUID that this field's data should be saved to.",
      },
      showHeading: {
        _type: Type.Boolean,
        _description: 'Whether to show a heading above the person attribute field.',
        _default: false,
      },
      label: {
        _type: Type.String,
        _default: null,
        _description: 'The label of the input. By default, uses the metadata `display` attribute.',
      },
      placeholder: {
        _type: Type.String,
        _default: '',
        _description: 'Placeholder that will appear in the input.',
      },
      defaultValue: {
        _type: Type.String,
        _default: null,
        _description:
          'Default value to apply for new registrations when this field has no existing value. For coded fields, use the answer concept UUID.',
      },
      readOnlyOnCreate: {
        _type: Type.Boolean,
        _default: false,
        _description:
          'Whether the field should be visible but locked while creating a new patient. The field remains editable when editing an existing patient.',
      },
      allowFutureDates: {
        _type: Type.Boolean,
        _default: true,
        _description: 'Indicates whether the date input field should allow the selection of future dates or not.',
      },
      allowPastDates: {
        _type: Type.Boolean,
        _default: true,
        _description: 'Indicates whether the date input field should allow the selection of past dates or not.',
      },
      validation: {
        required: { _type: Type.Boolean, _default: false },
        matches: {
          _type: Type.String,
          _default: null,
          _description: 'Optional RegEx for testing the validity of the input.',
        },
        maxLength: {
          _type: Type.Number,
          _default: personAttributeValueMaxLength,
          _description:
            'Maximum number of characters accepted by a text person attribute. Defaults to the width of the ' +
            'person_attribute.value column in OpenMRS (varchar(50)). A longer value is rejected or silently ' +
            'truncated when saved, so only raise this if that column has actually been widened.',
        },
      },
      locationTag: {
        _type: Type.String,
        _default: null,
        _description:
          'Only for fields with "person attribute" type `org.openmrs.Location`. This filters the list of location options in the dropdown based on their location tag. By default, all locations are shown.',
      },
      answerConceptSetUuid: {
        _type: Type.ConceptUuid,
        _default: null,
        _description:
          'For coded questions only. A concept which has the possible responses either as answers or as set members.',
      },
      answerConceptCodeSource: {
        _type: Type.String,
        _default: null,
        _description:
          'For coded person attributes, load alternate names and active SAME-AS reference codes from this concept source. Selection still stores the clinical concept UUID.',
      },
      customConceptAnswers: {
        _type: Type.Array,
        _elements: {
          uuid: {
            _type: Type.UUID,
            _description: 'Answer concept UUID',
          },
          label: {
            _type: Type.String,
            _default: null,
            _description: 'The custom label for the answer concept.',
          },
          code: {
            _type: Type.String,
            _default: null,
            _description: 'Optional local catalog code displayed before the answer label.',
          },
          color: {
            _type: Type.String,
            _default: null,
            _description: 'Optional six-digit hexadecimal color used as a visual swatch for the answer.',
            _validators: [
              validator((value: string) => !value || /^#[0-9a-f]{6}$/i.test(value), 'Invalid hexadecimal color'),
            ],
          },
        },
        _default: [],
        _description:
          'For coded questions only (obs or person attrbute). A list of custom concept answers. Overrides answers that come from the obs concept or from `answerSetConceptUuid`.',
      },
      codedInputType: {
        _type: Type.String,
        _default: 'select',
        _validators: [validators.oneOf(['select', 'radio'])],
        _description: 'For coded person attributes only. Render the answer list as a select or radio button group.',
      },
      searchable: {
        _type: Type.Boolean,
        _default: false,
        _description: 'For coded fields only. Render the answer list as a searchable combobox instead of a select.',
      },
      showIf: {
        foreignIdentifierPresent: {
          _type: Type.Boolean,
          _default: false,
          _description:
            'Only show this field when the patient has a foreign identifier selected, such as Carné de Extranjería, passport, or foreign identity document.',
        },
      },
    },
    // Do not add fields here. If you want to add a field in code, add it to built-in fields above.
    _default: [],
    _description:
      'Definitions for custom fields that can be used in sectionDefinitions. Can also be used to override built-in fields.',
  },
  fieldConfigurations: {
    causeOfDeath: {
      conceptUuid: {
        _type: Type.ConceptUuid,
        _description: 'The concept UUID to get cause of death answers',
        _default: '9272a14b-7260-4353-9e5b-5787b5dead9d',
      },
      required: { _type: Type.Boolean, _default: false },
    },
    name: {
      displayMiddleName: { _type: Type.Boolean, _default: true },
      allowUnidentifiedPatients: {
        _type: Type.Boolean,
        _default: true,
        _description: 'Whether to allow registering unidentified patients.',
      },
      defaultUnknownGivenName: {
        _type: Type.String,
        _default: 'DESCONOCIDO',
        _description: 'The given/first name to record for unidentified patients.',
      },
      defaultUnknownFamilyName: {
        _type: Type.String,
        _default: 'DESCONOCIDO',
        _description: 'The family/last name to record for unidentified patients.',
      },
      defaultUnknownFamilyName2: {
        _type: Type.String,
        _default: 'DESCONOCIDO',
        _description: 'The family/last name 2 to record for unidentified patients.',
      },
      unidentifiedPatientAttributeTypeUuid: {
        _type: Type.UUID,
        _default: '787f1ea9-1792-45e5-9076-699b1a0638cb',
        _description:
          'Person attribute type UUID used to mark an unidentified patient. The default is "Estado de Identificación en Admisión", which the patient flags of sihsalus-content read.',
      },
      unidentifiedPatientAttributeValue: {
        _type: Type.String,
        _default: 'bdb57e2a-d8fd-4e2b-8622-1ba60dcd3024',
        _description:
          'Value stored in `unidentifiedPatientAttributeTypeUuid` for an unidentified patient: a concept UUID when the attribute is coded.',
      },
      displayCapturePhoto: {
        _type: Type.Boolean,
        _default: true,
        _description: 'Whether to display capture patient photo slot on name field',
      },
      displayReverseFieldOrder: {
        _type: Type.Boolean,
        _default: false,
        _description: "Whether to display the name fields in the order 'Family name' -> 'Middle name' -> 'First name'",
      },
      requireFamilyName2: {
        _type: Type.Boolean,
        _default: false,
        _description: 'Whether the second family name (e.g. Apellido Materno in Peru) is required.',
      },
    },
    gender: {
      _type: Type.Array,
      _elements: {
        value: {
          _type: Type.String,
          _description:
            'Value that will be sent to the server. Limited to FHIR-supported values for Administrative Gender',
          _validators: [validators.oneOf(['male', 'female', 'other', 'unknown'])],
        },
        label: {
          _type: Type.String,
          _default: null,
          _description:
            'The label displayed for the sex option, if it should be different from the value (the value will be translated; the English "translation" is upper-case).',
        },
      },
      _default: [
        {
          value: 'male',
        },
        {
          value: 'female',
        },
        {
          value: 'other',
        },
        {
          value: 'unknown',
        },
      ],
      _description:
        'The options for sex selection during patient registration. This is Administrative Gender as it is called by FHIR (Possible options are limited to those defined in FHIR Administrative Gender, see https://hl7.org/fhir/R4/valueset-administrative-gender.html).',
    },
    address: {
      useAddressHierarchy: {
        enabled: {
          _type: Type.Boolean,
          _description: 'Whether to use the Address hierarchy in the registration form or not',
          _default: true,
        },
        useQuickSearch: {
          _type: Type.Boolean,
          _description:
            'Whether to use the quick searching through the address saved in the database pre-fill the form.',
          _default: true,
        },
        searchAddressByLevel: {
          _type: Type.Boolean,
          _description:
            "Whether to fill the addresses by levels, i.e. County => subCounty, the current field is dependent on it's previous field.",
          _default: false,
        },
        useAddressHierarchyLabel: {
          _type: Type.Object,
          _description: 'Whether to use custom labels for address hierarchy',
          _default: {},
        },
      },
    },
    dateOfBirth: {
      allowEstimatedDateOfBirth: {
        _type: Type.Boolean,
        _description: 'Whether to allow estimated date of birth for a patient during registration',
        _default: true,
      },
      useEstimatedDateOfBirth: {
        enabled: {
          _type: Type.Boolean,
          _description: 'Whether to use a fixed day and month for estimated date of birth',
          _default: false,
        },
        dayOfMonth: {
          _type: Type.Number,
          _description: 'The custom day of the month use on the estimated date of birth',
          _default: 1,
          _validators: [validators.inRange(1, 31)],
        },
        month: {
          _type: Type.Number,
          _description: 'The custom month to use on the estimated date of birth i.e 0 = Jan & 11 = Dec',
          _default: 0,
          _validators: [validators.inRange(0, 11)],
        },
      },
    },
    phone: {
      personAttributeUuid: {
        _type: Type.UUID,
        _default: '14d4f066-15f5-102d-96e4-000c29c2a5d7',
        _description: 'The UUID of the phone number person attribute type',
      },
      placeholder: {
        _type: Type.String,
        _default: '',
        _description: 'Placeholder that will appear in the phone input.',
      },
      validation: {
        required: { _type: Type.Boolean, _default: false },
        matches: {
          _type: Type.String,
          _default: null,
          _description: 'Optional RegEx for testing the validity of the input.',
        },
      },
    },
  },
  relationshipOptions: {
    minorResponsibleRelationshipTypes: {
      _type: Type.Array,
      _default: [],
      _description:
        'Relationship type UUID/direction values that satisfy the responsible family member or guardian requirement for minors.',
      _elements: {
        _type: Type.String,
      },
    },
    companionRelationshipType: {
      _type: Type.String,
      _default: '',
      _description:
        'Relationship type UUID/direction created in addition to the family link when a related person is marked as the patient companion.',
    },
  },
  links: {
    submitButton: {
      _type: Type.String,
      // biome-ignore lint/suspicious/noTemplateCurlyInString: OpenMRS resolves this runtime URL template.
      _default: '${openmrsSpaBase}/patient/${patientUuid}/chart',
      _validators: [validators.isUrlWithTemplateParameters(['patientUuid'])],
    },
  },
  defaultPatientIdentifierTypes: {
    _type: Type.Array,
    _elements: {
      _type: Type.PatientIdentifierTypeUuid,
    },
    _default: [],
  },
  hiddenPatientIdentifierTypeUuids: {
    _type: Type.Array,
    _description:
      'UUIDs of optional, system-managed patient identifier types to hide from manual registration controls while preserving existing values.',
    _elements: {
      _type: Type.PatientIdentifierTypeUuid,
    },
    _default: [],
  },
  registrationObs: {
    encounterTypeUuid: {
      _type: Type.UUID,
      _default: null,
      _description:
        'Obs created during registration will be associated with an encounter of this type. This must be set in order to use fields of type `obs`.',
    },
    encounterProviderRoleUuid: {
      _type: Type.UUID,
      _default: 'a0b03050-c99b-11e0-9572-0800200c9a66',
      _description: "The provider role to use for the registration encounter. Default is 'Unkown'.",
    },
    registrationFormUuid: {
      _type: Type.UUID,
      _default: null,
      _description:
        'The form UUID to associate with the registration encounter. By default no form will be associated.',
    },
  },
  freeTextFieldConceptUuid: {
    _default: '5622AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
    _type: Type.ConceptUuid,
  },
  sisVerification: {
    onlineVerificationUrl: {
      _type: Type.String,
      _default: defaultSisOnlineVerificationUrl,
      _description: 'URL HTTPS del portal externo que se abre para verificar la afiliación SIS.',
    },
    productConceptUuid: {
      _type: Type.ConceptUuid,
      _default: peruSisProductConceptUuid,
      _description:
        'Concepto coded "Producto SIS" cuyas respuestas (SIS Gratuito, SIS Para Todos, etc.) alimentan el desplegable del mini-formulario de verificación SIS manual.',
    },
  },
  _validators: [
    validator((config: RegistrationConfig) => {
      try {
        return new URL(config.sisVerification.onlineVerificationUrl).protocol === 'https:';
      } catch {
        return false;
      }
    }, '`sisVerification.onlineVerificationUrl` must be a valid HTTPS URL.'),
    validator(
      (config: RegistrationConfig) =>
        !config.bulkPatientImport.enabled || sha256Pattern.test(config.bulkPatientImport.approvedFileSha256),
      'When bulkPatientImport.enabled is true, `bulkPatientImport.approvedFileSha256` must be a 64-character lowercase SHA-256 digest.',
    ),
    validator(
      (config: RegistrationConfig) =>
        !config.bulkPatientImport.enabled || gitShaPattern.test(config.bulkPatientImport.approvedBuildSha),
      'When bulkPatientImport.enabled is true, `bulkPatientImport.approvedBuildSha` must be a 40-character lowercase Git SHA.',
    ),
    validator(
      (config: RegistrationConfig) =>
        !config.bulkPatientImport.enabled || isCanonicalWebOrigin(config.bulkPatientImport.approvedOrigin),
      'When bulkPatientImport.enabled is true, `bulkPatientImport.approvedOrigin` must be an exact HTTP(S) origin.',
    ),
    validator(
      (config: RegistrationConfig) =>
        !config.bulkPatientImport.enabled || isCanonicalUtcInstant(config.bulkPatientImport.approvalExpiresAt),
      'When bulkPatientImport.enabled is true, `bulkPatientImport.approvalExpiresAt` must be a canonical ISO-8601 UTC instant.',
    ),
    validator(
      (config: RegistrationConfig) =>
        !config.bulkPatientImport.enabled || uuidPattern.test(config.bulkPatientImport.approvedUserUuid),
      'When bulkPatientImport.enabled is true, `bulkPatientImport.approvedUserUuid` must be a valid UUID.',
    ),
    validator(
      (config: RegistrationConfig) =>
        !config.bulkPatientImport.enabled || uuidPattern.test(config.bulkPatientImport.approvedLocationUuid),
      'When bulkPatientImport.enabled is true, `bulkPatientImport.approvedLocationUuid` must be a valid UUID.',
    ),
    validator(
      (config: RegistrationConfig) =>
        !config.bulkPatientImport.enabled ||
        ['address4', 'cityVillage'].includes(config.bulkPatientImport.domicilioTarget),
      'When bulkPatientImport.enabled is true, `bulkPatientImport.domicilioTarget` must be `address4` or `cityVillage`.',
    ),
    validator(
      (config: RegistrationConfig) =>
        !config.fieldDefinitions.some((d) => d.type === 'obs') || config.registrationObs.encounterTypeUuid != null,
      "If fieldDefinitions contains any fields of type 'obs', `registrationObs.encounterTypeUuid` must be specified.",
    ),
    validator(
      (config: RegistrationConfig) =>
        config.sections.every((s) =>
          [...builtInSections, ...config.sectionDefinitions].map((sDef) => sDef.id).includes(s),
        ),
      (config: RegistrationConfig) => {
        const allowedSections = [...builtInSections, ...config.sectionDefinitions].map((sDef) => sDef.id);
        const badSection = config.sections.find((s) => !allowedSections.includes(s));
        return (
          `'${badSection}' is not a valid section ID. Valid section IDs include the built-in sections ${stringifyDefinitions(
            builtInSections,
          )}` +
          (config.sectionDefinitions.length
            ? `; and the defined sections ${stringifyDefinitions(config.sectionDefinitions)}.`
            : '.')
        );
      },
    ),
    validator(
      (config: RegistrationConfig) =>
        config.sectionDefinitions.every((sectionDefinition) =>
          sectionDefinition.fields.every((f) =>
            [...builtInFields, ...config.fieldDefinitions.map((fDef) => fDef.id)].includes(f),
          ),
        ),
      (config: RegistrationConfig) => {
        const allowedFields = [...builtInFields, ...config.fieldDefinitions.map((fDef) => fDef.id)];
        const badSection = config.sectionDefinitions.find((sectionDefinition) =>
          sectionDefinition.fields.some((f) => !allowedFields.includes(f)),
        );
        const badField = badSection.fields.find((f) => !allowedFields.includes(f));
        return (
          `The section definition '${
            badSection.id
          }' contains an invalid field '${badField}'. 'fields' can only contain the built-in fields '${builtInFields.join(
            "', '",
          )}'` +
          (config.fieldDefinitions.length
            ? `; or the defined fields ${stringifyDefinitions(config.fieldDefinitions)}.`
            : '.')
        );
      },
    ),
  ],
};

function stringifyDefinitions(sectionDefinitions: Array<SectionDefinition | FieldDefinition>) {
  return `'${sectionDefinitions.map((s) => s.id).join("', '")}'`;
}
