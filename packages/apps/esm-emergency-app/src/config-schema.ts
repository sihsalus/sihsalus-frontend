import { Type, validators } from '@openmrs/esm-framework';
import {
  INSURANCE_CODE_PERSON_ATTRIBUTE_TYPE_UUID,
  INSURANCE_TYPE_CONCEPT_SET_UUID,
  INSURANCE_TYPE_PERSON_ATTRIBUTE_TYPE_UUID,
} from '@openmrs/esm-patient-common-lib';
import type { DiagnosisType, ExitCondition, NoteText } from './attention/attention-note';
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
   * Pacientes triados con prioridad I-V pasan a esta cola para atención médica
   */
  emergencyAttentionQueueUuid: {
    _type: Type.UUID,
    _default: 'ebd44a3d-9ecd-47a0-aa49-1279386b3ffe',
    _description: 'UUID de la cola de atención de emergencias (post-triaje: prioridades I-V)',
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
        description: 'Emergencia',
        color: 'orange',
        style: null,
        sortWeight: 2,
        maxWaitTimeMinutes: 10,
      },
      {
        code: 'PRIORITY_III',
        conceptUuid: 'ef342bd8-6dd2-4abe-ac29-9eff842dcb8d',
        label: 'Prioridad III',
        description: 'Urgencia',
        color: 'yellow',
        style: null,
        sortWeight: 3,
        maxWaitTimeMinutes: 30,
      },
      {
        code: 'PRIORITY_IV',
        conceptUuid: '427a595a-a5ee-4ba7-bcb7-2503248efb31',
        label: 'Prioridad IV',
        description: 'Urgencia menor',
        color: 'green',
        style: null,
        sortWeight: 4,
        maxWaitTimeMinutes: 60,
      },
      {
        code: 'PRIORITY_V',
        conceptUuid: '8f320b10-7e06-45c7-b9c4-5a0c61a93f3e',
        label: 'Prioridad V',
        description: 'No urgencia',
        color: 'blue',
        style: null,
        sortWeight: 5,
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
          'Minutos máximos desde la llegada hasta la atención; 0 es atención inmediata. La NTS 042-MINSA, modificada por la RM 625-2026, fija 0, 10, 30, 60 y 120 para las prioridades de I a V.',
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
      _description: 'UUID del concepto para Prioridad II - Emergencia (Emergencia Urgente)',
    },
    priorityIIIConceptUuid: {
      _type: Type.ConceptUuid,
      _default: 'ef342bd8-6dd2-4abe-ac29-9eff842dcb8d',
      _description: 'UUID del concepto para Prioridad III - Urgencia (Urgencia Médica)',
    },
    priorityIVConceptUuid: {
      _type: Type.ConceptUuid,
      _default: '427a595a-a5ee-4ba7-bcb7-2503248efb31',
      _description: 'UUID del concepto para Prioridad IV - Urgencia menor (Urgencia Menor)',
    },
    /**
     * Conceptos de clasificación inicial (pre-triaje).
     * Estos son SEPARADOS de las prioridades I-V (post-triaje).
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
      'Problemas que se ofrecen como motivo de consulta al asignar la prioridad, con la que les corresponde según la NTS 042-MINSA (Anexo 4, RM 625-2026).',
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
   * Configuración de las notas de la atención de emergencia: la primera, las de evolución y la salida
   */
  attentionEncounter: {
    encounterTypeUuid: {
      _type: Type.UUID,
      _default: '1b70fe57-92c1-4e35-87f7-13d0e04ff12f',
      _description: 'UUID del encounter type "Atención en Emergencia"',
    },
    encounterRoleUuid: {
      _type: Type.UUID,
      _default: '240b26f9-dd88-4172-823d-4a8bfeb7841f',
      _description: 'UUID del encounter role de quien escribe la nota: Médico Responsable',
    },
    diagnosisConceptClassUuid: {
      _type: Type.UUID,
      _default: '8d4918b0-c2cc-11de-8d13-0010c6dffd0f',
      _description: 'UUID de la clase de concepto en la que se buscan los diagnósticos CIE-10',
    },
    /** Un texto por concepto */
    concepts: {
      visitReasonUuid: {
        _type: Type.ConceptUuid,
        _default: '71b58cff-879b-4358-98d5-2165434d4324',
        _description: 'Concepto Motivo de consulta',
      },
      illnessDurationUuid: {
        _type: Type.ConceptUuid,
        _default: '577876b1-0b6e-4c57-b4c3-7af969a1d501',
        _description: 'Concepto Tiempo de enfermedad',
      },
      symptomsUuid: {
        _type: Type.ConceptUuid,
        _default: '2eed3ae0-0a0f-4280-af03-9ca293948893',
        _description: 'Concepto Signos y síntomas principales',
      },
      illnessAccountUuid: {
        _type: Type.ConceptUuid,
        _default: '392aba5c-5f5a-46f1-9506-5869c0e1bd31',
        _description: 'Concepto Relato cronológico de la enfermedad',
      },
      historyUuid: {
        _type: Type.ConceptUuid,
        _default: 'cb6ac639-5ae3-445d-a4ed-b6887aea3176',
        _description: 'Concepto Especificar antecedente personal',
      },
      generalConditionUuid: {
        _type: Type.ConceptUuid,
        _default: 'b564fd45-c5e8-4889-ba05-e878b485cdd1',
        _description: 'Concepto Estado General',
      },
      consciousnessUuid: {
        _type: Type.ConceptUuid,
        _default: '2944f99e-bda8-4acc-8a4e-d5709dd82041',
        _description: 'Concepto Conciencia y orientación',
      },
      skinUuid: {
        _type: Type.ConceptUuid,
        _default: '23205e1e-fa88-43e0-a421-452516c04f9e',
        _description: 'Concepto Piel y Faneras',
      },
      physicalExamUuid: {
        _type: Type.ConceptUuid,
        _default: '7b6a7d70-e6f1-4591-be1a-301a5aeb4ef7',
        _description: 'Concepto Examen físico (descripción)',
      },
      subjectiveUuid: {
        _type: Type.ConceptUuid,
        _default: 'f0000202-0000-4000-8000-000000000202',
        _description: 'Concepto SOAP subjetivo, para la nota de evolución',
      },
      objectiveUuid: {
        _type: Type.ConceptUuid,
        _default: '160532AAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
        _description: 'Concepto SOAP objetivo, para la nota de evolución',
      },
      diagnosesUuid: {
        _type: Type.ConceptUuid,
        _default: 'b746ba2a-5de9-4269-a290-ee832fe3f747',
        _description: 'Concepto Diagnósticos, para quien no puede registrar diagnósticos CIE-10',
      },
      auxiliaryExamsUuid: {
        _type: Type.ConceptUuid,
        _default: 'c099c045-7434-4d17-9dab-2a1a2637f31d',
        _description: 'Concepto Exámenes auxiliares',
      },
      workPlanUuid: {
        _type: Type.ConceptUuid,
        _default: '5628516a-71b4-4532-8fbf-291d83a25113',
        _description: 'Concepto Plan de Trabajo',
      },
      treatmentUuid: {
        _type: Type.ConceptUuid,
        _default: 'b8723c0f-b7e5-4ab2-bda6-dc59616a428e',
        _description: 'Concepto Tratamiento',
      },
      destinationUuid: {
        _type: Type.ConceptUuid,
        _default: 'af5ac8e2-21b3-4d1f-b167-f54cdcf7188d',
        _description: 'Concepto Motivo del Alta: a dónde va el paciente al salir de emergencia',
      },
      referralFacilityUuid: {
        _type: Type.ConceptUuid,
        _default: '6a1e18c1-8874-45fe-92dd-26758d5d6ba7',
        _description: 'Concepto Establecimiento destino de la referencia',
      },
      dischargeInstructionsUuid: {
        _type: Type.ConceptUuid,
        _default: '29c8eb15-24ae-4dab-b2ed-2ac60f6bc57d',
        _description: 'Concepto Indicaciones a la Alta',
      },
    },
    /** Tipo de cada diagnóstico, según la NTS 139 */
    diagnosisTypes: {
      conceptUuid: {
        _type: Type.ConceptUuid,
        _default: '2d53d39f-c93f-4128-8f7c-1bb45b498497',
        _description: 'Concepto Tipo de diagnóstico (pregunta)',
      },
      presumptiveUuid: {
        _type: Type.ConceptUuid,
        _default: '4f59cf03-f888-4d34-a5dc-f24269b1945d',
        _description: 'Respuesta Presuntivo',
      },
      definitiveUuid: {
        _type: Type.ConceptUuid,
        _default: '2c60a8f6-1787-41be-8434-30ebeb5656ff',
        _description: 'Respuesta Definitivo',
      },
      repeatedUuid: {
        _type: Type.ConceptUuid,
        _default: '6f653861-8469-4dfa-a0b5-2804f1cfc527',
        _description: 'Respuesta Repetitivo',
      },
    },
    /** Condición del paciente al salir de emergencia */
    exitConditions: {
      conceptUuid: {
        _type: Type.ConceptUuid,
        _default: 'a280f2b1-ab9d-433c-92ef-2976f5812e4e',
        _description: 'Concepto Condiciones de Egreso (pregunta)',
      },
      curedUuid: {
        _type: Type.ConceptUuid,
        _default: '0da62a25-074a-4337-b8b1-f7962386851c',
        _description: 'Respuesta Curada',
      },
      improvedUuid: {
        _type: Type.ConceptUuid,
        _default: '70d73d95-397f-477e-8c03-c93268e12b9c',
        _description: 'Respuesta Mejorada',
      },
      notTreatedUuid: {
        _type: Type.ConceptUuid,
        _default: '06bc04f6-aed0-41cc-b4b7-22216b737a41',
        _description: 'Respuesta No Tratada',
      },
      referredUuid: {
        _type: Type.ConceptUuid,
        _default: 'e5564c12-bf4d-442e-b250-041069469cb2',
        _description: 'Respuesta Referida',
      },
      atOwnRequestUuid: {
        _type: Type.ConceptUuid,
        _default: '19885ea5-f0ae-4568-82e8-2c40f595fd87',
        _description: 'Respuesta A su Solicitud',
      },
      escapedUuid: {
        _type: Type.ConceptUuid,
        _default: '048fa4b5-e5a0-48ee-bd30-09e7541d35e3',
        _description: 'Respuesta Fugada',
      },
      deceasedUuid: {
        _type: Type.ConceptUuid,
        _default: '830a8966-35e8-4d68-8ac4-5f891c6f3926',
        _description: 'Respuesta Fallecida',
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
      'Si es true, la visita de emergencia se cierra (stopDatetime) al registrar la salida del paciente. Mientras sigue en emergencia, la visita queda abierta.',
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
    encounterRoleUuid: string;
    diagnosisConceptClassUuid: string;
    concepts: Record<`${NoteText}Uuid`, string>;
    diagnosisTypes: Record<'conceptUuid' | `${DiagnosisType}Uuid`, string>;
    exitConditions: Record<'conceptUuid' | `${ExitCondition}Uuid`, string>;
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
