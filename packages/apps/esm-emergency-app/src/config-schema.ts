import { Type, validators } from '@openmrs/esm-framework';
import {
  INSURANCE_CODE_PERSON_ATTRIBUTE_TYPE_UUID,
  INSURANCE_TYPE_CONCEPT_SET_UUID,
  INSURANCE_TYPE_PERSON_ATTRIBUTE_TYPE_UUID,
} from '@openmrs/esm-patient-common-lib';
import { type TriageProblem, triageProblemGroups, triageProblems } from './emergency-workflow/triage-problems';
import { triagePriorities } from './emergency-workflow/utils/priority-calculator';

/**
 * Configuration schema for the Emergency module.
 *
 * In OpenMRS Microfrontends, all config parameters are optional. Thus,
 * all elements must have a reasonable default. A good default is one
 * that works well with the reference application.
 *
 * To understand the schema below, please read the configuration system
 * documentation:
 *   https://openmrs.github.io/openmrs-esm-core/#/main/config
 * Note especially the section "How do I make my module configurable?"
 *   https://openmrs.github.io/openmrs-esm-core/#/main/config?id=im-developing-an-esm-module-how-do-i-make-it-configurable
 * and the Schema Reference
 *   https://openmrs.github.io/openmrs-esm-core/#/main/config?id=schema-reference
 */

const priorityTagColors = [
  'red',
  'orange',
  'yellow',
  'magenta',
  'purple',
  'blue',
  'cyan',
  'teal',
  'green',
  'gray',
  'cool-gray',
  'warm-gray',
  'high-contrast',
  'outline',
] as const;
type PriorityTagColor = (typeof priorityTagColors)[number];

const tagStyles = ['bold'] as const;
type TagStyle = (typeof tagStyles)[number];

export const configSchema = {
  /**
   * UUID de la cola de triaje de emergencias (pre-triaje)
   * Pacientes recién registrados entran aquí con clasificación emergencia/urgencia
   */
  emergencyTriageQueueUuid: {
    _type: Type.UUID,
    _default: 'b1c5bb01-d78f-4f7e-b66d-b8bfe6887cf0',
    _description: 'UUID de la cola de triaje de emergencias (pre-triaje: emergencia/urgencia)',
  },

  /**
   * UUID de la cola de atención de emergencias (post-triaje)
   * Pacientes triados con prioridad I-IV pasan a esta cola para atención médica
   */
  emergencyAttentionQueueUuid: {
    _type: Type.UUID,
    _default: 'ebd44a3d-9ecd-47a0-aa49-1279386b3ffe',
    _description: 'UUID de la cola de atención de emergencias (post-triaje: prioridades I-IV)',
  },

  /**
   * UUID de la ubicación principal de emergencias
   * Por ejemplo: Outpatient Clinic (fallback)
   */
  emergencyLocationUuid: {
    _type: Type.UUID,
    _default: '35d2234e-129a-4c40-abb2-1ae0b2400003',
    _description: 'UUID de la ubicación principal del servicio de emergencias (UPSS - EMERGENCIA)',
  },

  /**
   * UUID de la ubicación UPSS - EMERGENCIA
   * Ubicación específica para la unidad productora de servicios de salud de emergencias
   */
  upssEmergencyLocationUuid: {
    _type: Type.UUID,
    _default: '35d2234e-129a-4c40-abb2-1ae0b2400003',
    _description: 'UUID de la ubicación UPSS - EMERGENCIA',
  },

  /**
   * UUIDs de los estados de la cola de emergencias
   * Define los estados permitidos para el flujo de atención
   */
  queueStatuses: {
    waitingUuid: {
      _type: Type.UUID,
      _default: '51ae5e4d-b72b-4912-bf31-a17efb690aeb',
      _description: 'UUID del estado "En espera"',
    },
    inServiceUuid: {
      _type: Type.UUID,
      _default: '9d7c8a4b-2c08-4f54-b2dd-5c5fd325029c',
      _description: 'UUID del estado "Atendiéndose / En servicio"',
    },
    finishedServiceUuid: {
      _type: Type.UUID,
      _default: '707b1d1e-d7f7-4dad-a382-3734e35933c3',
      _description: 'UUID del estado "Servicio finalizado"',
    },
  },
  /**
   * Configuración de prioridades según Norma Técnica Peruana
   * Cada prioridad debe mapearse a un concepto UUID existente en OpenMRS.
   *
   * IMPORTANTE: Los UUIDs deben ser configurados en los archivos de configuración
   * del backend (config-pucp.json o config-openmrs.json) después de crear los
   * conceptos correspondientes en OpenMRS.
   */
  priorityConfigs: {
    _type: Type.Array,
    _default: [
      {
        code: 'PRIORITY_I',
        conceptUuid: '9b4acfe0-735f-4701-b1c8-4fbf4a66bb7e',
        label: 'Prioridad I',
        description: 'Gravedad súbita extrema',
        color: 'red',
        style: 'bold',
        sortWeight: 1,
        maxWaitTimeMinutes: 0,
      },
      {
        code: 'PRIORITY_II',
        conceptUuid: '1606e719-d480-40c9-b586-835458ad0a96',
        label: 'Prioridad II',
        description: 'Urgencia mayor',
        color: 'orange',
        style: null,
        sortWeight: 2,
        maxWaitTimeMinutes: 10,
      },
      {
        code: 'PRIORITY_III',
        conceptUuid: 'ef342bd8-6dd2-4abe-ac29-9eff842dcb8d',
        label: 'Prioridad III',
        description: 'Urgencia menor',
        color: 'yellow',
        style: null,
        sortWeight: 3,
        maxWaitTimeMinutes: 20,
      },
      {
        code: 'PRIORITY_IV',
        conceptUuid: '427a595a-a5ee-4ba7-bcb7-2503248efb31',
        label: 'Prioridad IV',
        description: 'Patología aguda común',
        color: 'green',
        style: null,
        sortWeight: 4,
        maxWaitTimeMinutes: 120,
      },
    ],
    _description: 'Configuración de prioridades de emergencia según norma técnica peruana',
    _elements: {
      code: {
        _type: Type.String,
        _description: 'Código de la prioridad (ej: PRIORITY_I, PRIORITY_II)',
      },
      conceptUuid: {
        _type: Type.ConceptUuid,
        _description: 'UUID del concepto de prioridad en OpenMRS',
      },
      label: {
        _type: Type.String,
        _description: 'Etiqueta de visualización de la prioridad',
      },
      description: {
        _type: Type.String,
        _description: 'Descripción de la prioridad',
      },
      color: {
        _type: Type.String,
        _default: 'gray',
        _description: 'Color del tag de prioridad (red, orange, green, etc.)',
        _validators: [validators.oneOf(priorityTagColors)],
      },
      style: {
        _type: Type.String,
        _default: null,
        _description: 'Estilo del tag (bold para Prioridad I)',
        _validators: [validators.oneOf(tagStyles)],
      },
      sortWeight: {
        _type: Type.Number,
        _default: 1,
        _description: 'Peso de ordenamiento (menor = mayor prioridad)',
      },
      maxWaitTimeMinutes: {
        _type: Type.Number,
        _default: 0,
        _description:
          'Minutos máximos desde la llegada hasta la atención; 0 es atención inmediata. La NT 042-MINSA (Anexo 1) fija 0, 10 y 20 para I, II y III; para IV no fija ninguno y 120 es un valor local.',
      },
    },
  },

  /**
   * Concepto UUID por defecto para cada nivel de prioridad
   * Estos UUIDs deben ser configurados después de crear los conceptos en OpenMRS
   */
  concepts: {
    priorityIConceptUuid: {
      _type: Type.ConceptUuid,
      _default: '9b4acfe0-735f-4701-b1c8-4fbf4a66bb7e',
      _description: 'UUID del concepto para Prioridad I - Gravedad súbita extrema (Emergencia Inmediata)',
    },
    priorityIIConceptUuid: {
      _type: Type.ConceptUuid,
      _default: '1606e719-d480-40c9-b586-835458ad0a96',
      _description: 'UUID del concepto para Prioridad II - Urgencia mayor (Emergencia Urgente)',
    },
    priorityIIIConceptUuid: {
      _type: Type.ConceptUuid,
      _default: 'ef342bd8-6dd2-4abe-ac29-9eff842dcb8d',
      _description: 'UUID del concepto para Prioridad III - Urgencia menor (Urgencia Médica)',
    },
    priorityIVConceptUuid: {
      _type: Type.ConceptUuid,
      _default: '427a595a-a5ee-4ba7-bcb7-2503248efb31',
      _description: 'UUID del concepto para Prioridad IV - Patología aguda común (Urgencia Menor)',
    },
    /**
     * Conceptos de clasificación inicial (pre-triaje).
     * Estos son SEPARADOS de las prioridades I-IV (post-triaje).
     */
    emergencyConceptUuid: {
      _type: Type.ConceptUuid,
      _default: 'e724bdb6-2c75-4b6f-a00c-d43f2c372974',
      _description:
        'UUID del concepto "Emergencia" (clasificación pre-triaje). Debe ser miembro del set Clasificación Pre-Triaje de la cola de triaje.',
    },
    urgencyConceptUuid: {
      _type: Type.ConceptUuid,
      _default: '89f8fab4-37ab-48bc-a84c-5da98a15b985',
      _description:
        'UUID del concepto "Urgencia" (clasificación pre-triaje). Debe ser miembro del set Clasificación Pre-Triaje de la cola de triaje.',
    },
  },

  /**
   * Problemas que se ofrecen como motivo de consulta al asignar la prioridad
   */
  triageProblems: {
    _type: Type.Array,
    _default: triageProblems,
    _description:
      'Problemas que se ofrecen como motivo de consulta al asignar la prioridad, con la que les corresponde según la NT 042-MINSA (Anexo 4).',
    _elements: {
      name: {
        _type: Type.String,
        _description: 'Nombre del problema',
      },
      priority: {
        _type: Type.String,
        _description: 'Prioridad que le corresponde (I, II, III o IV)',
        _validators: [validators.oneOf(triagePriorities)],
      },
      group: {
        _type: Type.String,
        _default: 'all',
        _description:
          'A quiénes se ofrece: a todos (all), a adultos (adults), a menores de 18 años (children) o a mujeres (women)',
        _validators: [validators.oneOf(triageProblemGroups)],
      },
    },
  },

  /**
   * Configuración del encounter de triaje
   * Encounter type y conceptos de los signos vitales que sirven para sugerir la prioridad
   */
  triageEncounter: {
    encounterTypeUuid: {
      _type: Type.UUID,
      _default: '978deb64-358e-4c78-bbb0-04cea73df805',
      _description:
        'UUID del tipo Triaje de Emergencia para clasificaciones nuevas, separado del registro longitudinal de signos vitales y del tipo histórico mixto.',
    },
    concepts: {
      systolicBloodPressureUuid: {
        _type: Type.ConceptUuid,
        _default: '5085AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
        _description: 'Concepto Presión arterial sistólica, el mismo que usa el formulario de signos vitales',
      },
      diastolicBloodPressureUuid: {
        _type: Type.ConceptUuid,
        _default: '5086AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
        _description: 'Concepto Presión arterial diastólica, el mismo que usa el formulario de signos vitales',
      },
      pulseUuid: {
        _type: Type.ConceptUuid,
        _default: '5087AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
        _description: 'Concepto Pulso, el mismo que usa el formulario de signos vitales',
      },
      temperatureUuid: {
        _type: Type.ConceptUuid,
        _default: '5088AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
        _description: 'Concepto Temperatura, el mismo que usa el formulario de signos vitales',
      },
      oxygenSaturationUuid: {
        _type: Type.ConceptUuid,
        _default: '5092AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
        _description: 'Concepto Saturación de oxígeno, el mismo que usa el formulario de signos vitales',
      },
      respiratoryRateUuid: {
        _type: Type.ConceptUuid,
        _default: '5242AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
        _description: 'Concepto Frecuencia respiratoria, el mismo que usa el formulario de signos vitales',
      },
      glasgowTotalUuid: {
        _type: Type.ConceptUuid,
        _default: '9ba86e50-a4fd-48b7-b8b2-f537fde5a382',
        _description: 'Concepto Total de la escala de Glasgow, el mismo que usa el formulario de signos vitales',
      },
    },
  },

  /**
   * Configuración del encounter de atención de emergencia
   * Encounter type y conceptos para diagnóstico, tratamiento y exámenes auxiliares
   */
  attentionEncounter: {
    encounterTypeUuid: {
      _type: Type.UUID,
      _default: '1b70fe57-92c1-4e35-87f7-13d0e04ff12f',
      _description: 'UUID del encounter type "Atención en Emergencia"',
    },
    concepts: {
      diagnosisUuid: {
        _type: Type.ConceptUuid,
        _default: '6080231e-f27e-4ee6-93ba-ea2ca0bf2906',
        _description: 'Concepto Diagnóstico (Text)',
      },
      treatmentUuid: {
        _type: Type.ConceptUuid,
        _default: 'b8723c0f-b7e5-4ab2-bda6-dc59616a428e',
        _description: 'Concepto Tratamiento (Text)',
      },
      auxiliaryExamsUuid: {
        _type: Type.ConceptUuid,
        _default: '291971f3-d912-4b7f-946a-9d071c888a9f',
        _description: 'Concepto Exámenes Auxiliares Realizados (Text)',
      },
    },
  },

  /**
   * Intervalo de auto-refresh para la cola de emergencias (en milisegundos)
   */
  autoRefreshInterval: {
    _type: Type.Number,
    _default: 30000, // 30 segundos
    _description: 'Intervalo de auto-refresh en milisegundos para la cola de emergencias',
  },

  /**
   * Tipo de visita para emergencias
   * Este UUID debe coincidir con el tipo de visita "Emergency" o "Emergencia" en OpenMRS
   */
  emergencyVisitTypeUuid: {
    _type: Type.UUID,
    _default: 'c2a1d3e2-4b8f-4326-94d9-7f6c9a1b7c98',
    _description: 'UUID del tipo de visita para emergencias',
  },

  closeVisitOnDisposition: {
    _type: Type.Boolean,
    _default: true,
    _description:
      'Si es true, la visita de emergencia se cierra (stopDatetime) al registrar la atención y finalizar la entrada de cola.',
  },

  /**
   * Configuración para registro rápido de pacientes
   */
  patientRegistration: {
    defaultIdentifierTypeUuid: {
      _type: Type.UUID,
      _default: '550e8400-e29b-41d4-a716-446655440001', // DNI - 8 dígitos numéricos
      _description: 'UUID del tipo de documento de identidad por defecto para nuevos pacientes (DNI)',
    },
    foreignCardIdentifierTypeUuid: {
      _type: Type.UUID,
      _default: '550e8400-e29b-41d4-a716-446655440002',
      _description: 'UUID del tipo de documento Carné de Extranjería',
    },
    passportIdentifierTypeUuid: {
      _type: Type.UUID,
      _default: '550e8400-e29b-41d4-a716-446655440003',
      _description: 'UUID del tipo de documento Pasaporte',
    },
    dieIdentifierTypeUuid: {
      _type: Type.UUID,
      _default: '8d793bee-c2cc-11de-8d13-0010c6dffd0f',
      _description: 'UUID del tipo interoperable DIE, presentado como Cédula de Identidad',
    },
    liveBirthCertificateIdentifierTypeUuid: {
      _type: Type.UUID,
      _default: '8d79403a-c2cc-11de-8d13-0010c6dffd0f',
      _description: 'UUID del tipo de documento Certificado de Nacido Vivo',
    },
    otherIdentifierTypeUuid: {
      _type: Type.UUID,
      _default: '550e8400-e29b-41d4-a716-446655440004',
      _description: 'UUID del tipo de identificador genérico OTROS para documentos no especificados',
    },
    defaultLocationUuid: {
      _type: Type.UUID,
      _default: '35d2234e-129a-4c40-abb2-1ae0b2400003',
      _description: 'UUID de la ubicación por defecto para registro de pacientes en emergencias (UPSS - EMERGENCIA)',
    },
    identifierSourceUuid: {
      _type: Type.UUID,
      _default: '8549f706-7e85-4c1d-9424-217d50a2988b',
      _description: 'UUID del identifier source (idgen) para auto-generar N° Historia Clínica',
    },
    openMrsIdIdentifierTypeUuid: {
      _type: Type.UUID,
      _default: '05a29f94-c0ed-11e2-94be-8c13b969e334',
      _description: 'UUID del identifier type "N° Historia Clínica"',
    },
    nationalityAttributeTypeUuid: {
      _type: Type.UUID,
      _default: '9b3df0a1-0c58-4f55-9868-9c38f1db1007',
      _description: 'UUID del person attribute type País de Nacionalidad (Coded → Concept)',
    },
    nationalityConceptSetUuid: {
      _type: Type.ConceptUuid,
      _default: '7869ef7a-be6c-4108-9ee5-9cc7470e0b2d',
      _description: 'UUID del conjunto de conceptos que contiene las nacionalidades permitidas',
    },
    peruNationalityConceptUuid: {
      _type: Type.ConceptUuid,
      _default: 'e0370dea-d480-4721-a438-97a77d6c3349',
      _description: 'UUID del concepto Perú usado cuando un DNI válido confirma nacionalidad peruana',
    },
    insuranceTypeAttributeTypeUuid: {
      _type: Type.UUID,
      _default: INSURANCE_TYPE_PERSON_ATTRIBUTE_TYPE_UUID,
      _description: 'UUID del person attribute type Tipo de Seguro de Salud (Coded → Concept)',
    },
    insuranceCodeAttributeTypeUuid: {
      _type: Type.UUID,
      _default: INSURANCE_CODE_PERSON_ATTRIBUTE_TYPE_UUID,
      _description: 'UUID del person attribute type Código de Seguro (Text)',
    },
    responsibleTypeAttributeTypeUuid: {
      _type: Type.UUID,
      _default: '0f2f2f40-c978-491f-8931-8febaafeec84',
      _description:
        'UUID opcional del person attribute type para tipo de responsable (familia, policía, paramédico, institución, etc.).',
    },
    communicationConditionAttributeTypeUuid: {
      _type: Type.UUID,
      _default: 'ee0fb3c8-0432-4035-97c1-e2315d347310',
      _description:
        'UUID opcional del person attribute type para condición de comunicación del paciente al ingreso de emergencia.',
    },
    identificationStatusAttributeTypeUuid: {
      _type: Type.UUID,
      _default: '787f1ea9-1792-45e5-9076-699b1a0638cb',
      _description:
        'UUID opcional del person attribute type para estado de identificación: pending, partial, confirmed, merged.',
    },
    identificationStatusConcepts: {
      pendingUuid: {
        _type: Type.ConceptUuid,
        _default: 'bdb57e2a-d8fd-4e2b-8622-1ba60dcd3024',
        _description:
          'UUID opcional del concepto que representa estado de identificación = pendiente (si el person attribute type es Coded).',
      },
      partialUuid: {
        _type: Type.ConceptUuid,
        _default: '37ea79cb-9ae7-4297-8e56-8c374561c73c',
        _description:
          'UUID opcional del concepto que representa estado de identificación = parcial (si el person attribute type es Coded).',
      },
      confirmedUuid: {
        _type: Type.ConceptUuid,
        _default: '9e42f0f1-d989-4604-902e-8a33f474f01e',
        _description:
          'UUID opcional del concepto que representa estado de identificación = confirmado (si el person attribute type es Coded).',
      },
      mergedUuid: {
        _type: Type.ConceptUuid,
        _default: '8e9518a2-828d-4e50-a110-d964b63e51e2',
        _description:
          'UUID opcional del concepto que representa estado de identificación = fusionado (si el person attribute type es Coded).',
      },
    },
    administrativeNotesVisitAttributeTypeUuid: {
      _type: Type.UUID,
      _default: '6ffc9f6b-a9fb-434e-9b2d-4a2591cc16b3',
      _description:
        'UUID opcional del visit attribute type para observaciones administrativas de registro de emergencia.',
    },
    insuranceTypeConceptSetUuid: {
      _type: Type.ConceptUuid,
      _default: INSURANCE_TYPE_CONCEPT_SET_UUID,
      _description:
        'UUID del catálogo canónico «Tipo de seguro» (pregunta coded / concept set) del que se cargan las opciones del campo Seguro.',
    },
  },
};

export interface PriorityConfig {
  code: string;
  conceptUuid: string;
  label: string;
  description: string;
  color: PriorityTagColor;
  style: TagStyle | null;
  sortWeight: number;
  maxWaitTimeMinutes: number;
}

export interface Config {
  emergencyTriageQueueUuid: string;
  emergencyAttentionQueueUuid: string;
  emergencyLocationUuid: string;
  upssEmergencyLocationUuid: string;
  queueStatuses: {
    waitingUuid: string;
    inServiceUuid: string;
    finishedServiceUuid: string;
  };
  priorityConfigs: Array<PriorityConfig>;
  concepts: {
    priorityIConceptUuid: string;
    priorityIIConceptUuid: string;
    priorityIIIConceptUuid: string;
    priorityIVConceptUuid: string;
    emergencyConceptUuid: string;
    urgencyConceptUuid: string;
  };
  triageProblems: Array<TriageProblem>;
  triageEncounter: {
    encounterTypeUuid: string;
    concepts: {
      systolicBloodPressureUuid: string;
      diastolicBloodPressureUuid: string;
      pulseUuid: string;
      temperatureUuid: string;
      oxygenSaturationUuid: string;
      respiratoryRateUuid: string;
      glasgowTotalUuid: string;
    };
  };
  attentionEncounter: {
    encounterTypeUuid: string;
    concepts: {
      diagnosisUuid: string;
      treatmentUuid: string;
      auxiliaryExamsUuid: string;
    };
  };
  autoRefreshInterval: number;
  emergencyVisitTypeUuid: string;
  closeVisitOnDisposition: boolean;
  patientRegistration: {
    defaultIdentifierTypeUuid: string;
    foreignCardIdentifierTypeUuid: string;
    passportIdentifierTypeUuid: string;
    dieIdentifierTypeUuid: string;
    liveBirthCertificateIdentifierTypeUuid: string;
    otherIdentifierTypeUuid: string;
    defaultLocationUuid: string;
    identifierSourceUuid: string;
    openMrsIdIdentifierTypeUuid: string;
    nationalityAttributeTypeUuid: string;
    nationalityConceptSetUuid: string;
    peruNationalityConceptUuid: string;
    insuranceTypeAttributeTypeUuid: string;
    insuranceCodeAttributeTypeUuid: string;
    responsibleTypeAttributeTypeUuid: string | null;
    communicationConditionAttributeTypeUuid: string | null;
    identificationStatusAttributeTypeUuid: string | null;
    identificationStatusConcepts: {
      pendingUuid: string | null;
      partialUuid: string | null;
      confirmedUuid: string | null;
      mergedUuid: string | null;
    };
    administrativeNotesVisitAttributeTypeUuid: string | null;
    insuranceTypeConceptSetUuid: string;
  };
}
