import { Button } from '@carbon/react';
import { Download, Printer } from '@carbon/react/icons';
import { createErrorHandler, showModal, showSnackbar, useConfig, usePatient, useSession } from '@openmrs/esm-framework';
import type { TFunction } from 'i18next';
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ConfigObject } from '../config-schema';
import { useAmbulatoryVisitGuard } from '../hooks';
import { moduleName } from '../utils/constants';
import { formatDeceasedName } from '../utils/utils';
import styles from './consulta-externa-dashboard.scss';
import type { ConsultaExternaTabId } from './consulta-externa-tabs';
import {
  getMissingPatientInstructionsRequirements,
  getMissingRecetaUnicaRequirements,
  getMissingVisitSummaryRequirements,
  type OutpatientDocumentRequirement,
} from './outpatient-document-requirements';
import { useOutpatientFacilityIdentity } from './outpatient-facility.resource';
import { fetchNextScheduledAppointment, isUpcomingScheduledAppointment } from './outpatient-next-appointment.resource';
import { printPdfBytes } from './outpatient-pdf-print';
import {
  buildOutpatientVisitSummary,
  fetchOutpatientVisitSummarySource,
  getLinkedAppointmentUuids,
  type OutpatientSummaryPatient,
  type OutpatientVisitSummary,
} from './outpatient-visit-summary.resource';
import {
  createOutpatientPatientInstructionsFileName,
  createOutpatientPatientInstructionsPdf,
  createOutpatientRecetaUnicaFileName,
  createOutpatientRecetaUnicaPdf,
  createOutpatientVisitSummaryFileName,
  createOutpatientVisitSummaryPdf,
  downloadOutpatientVisitSummaryPdf,
  type OutpatientPatientInstructionsPdfLabels,
  type OutpatientRecetaUnicaPdfLabels,
  type OutpatientVisitSummaryPdfLabels,
} from './outpatient-visit-summary-pdf';
import { generateRecetaUnicaNumber } from './receta-unica.resource';

interface OutpatientVisitSummaryDownloadProps {
  patientUuid: string;
  /** Explicitly selected, finalized visit; never falls back to the active visit. */
  historicalVisitUuid?: string;
  /** Lets the blocked-document modal send the clinician to the tab that owns the missing datum. */
  onNavigateToTab?: (tabId: ConsultaExternaTabId) => void;
}

type GenerationTarget = 'patient-instructions' | 'receta-unica' | 'visit-summary';
type IsGenerationCurrent = () => boolean;

interface VerifiedOutpatientSummary {
  linkedAppointmentUuids: string[];
  summary: OutpatientVisitSummary;
}

function getIdentifierLabel(identifier: fhir4.Identifier): string {
  return (
    identifier.type?.text ??
    identifier.type?.coding?.find((coding) => coding.display)?.display ??
    identifier.system?.split('/').filter(Boolean).pop() ??
    'ID'
  );
}

function formatPatientAddress(patient: fhir4.Patient): string | null {
  const address = patient.address?.find((candidate) => candidate.use === 'home') ?? patient.address?.[0];
  if (!address) return null;
  const parts = [
    ...(address.line ?? []),
    address.district,
    address.city,
    address.state,
    address.postalCode,
    address.country,
  ]
    .map((part) => part?.trim())
    .filter((part): part is string => Boolean(part));
  return [...new Set(parts)].join(', ') || null;
}

export function toSummaryPatient(patient: fhir4.Patient): OutpatientSummaryPatient | null {
  if (!patient.id) return null;
  const name = formatDeceasedName(patient);
  if (!name) return null;
  const identifiers = (patient.identifier ?? []).flatMap((identifier) => {
    const value = identifier.value?.trim();
    return value ? [{ label: getIdentifierLabel(identifier), value }] : [];
  });
  return {
    uuid: patient.id,
    name,
    identifiers,
    birthDate: patient.birthDate ?? null,
    gender: patient.gender ?? null,
    address: formatPatientAddress(patient),
  };
}

function getVisitSummaryLabels(t: TFunction): OutpatientVisitSummaryPdfLabels {
  return {
    title: t('outpatientCareReport', 'Resumen de atención ambulatoria'),
    patient: t('patient', 'Paciente'),
    identifiers: t('identifiers', 'Identificadores'),
    birthDate: t('birthDate', 'Fecha de nacimiento'),
    gender: t('gender', 'Sexo'),
    visit: t('visit', 'Visita'),
    visitDate: t('visitDate', 'Fecha y hora de atención'),
    visitType: t('visitType', 'Tipo de visita'),
    location: t('location', 'Lugar de atención'),
    professional: t('responsibleHealthProfessional', 'Personal de salud responsable'),
    responsibleProfessionalMissing: t(
      'responsibleProfessionalMissingForPrint',
      'No registrado — completar manualmente',
    ),
    professionalRegistration: t('professionalRegistration', 'N.° de colegiatura'),
    professionalRegistrationMissing: t(
      'professionalRegistrationMissingForPrint',
      'No registrado — completar manualmente',
    ),
    clinicalEncounterDateMissing: t(
      'clinicalEncounterDateMissingForPrint',
      'No registrada — verificar historia clínica',
    ),
    incompleteClinicalRecordWarning: t(
      'outpatientIncompleteClinicalRecordPrintWarning',
      'ADVERTENCIA: registro clínico histórico o incompleto. No fue posible verificar íntegramente un único encuentro clínico, diagnóstico principal CIE-10 y profesional responsable. Revise y complete los datos manuales antes de firmar o entregar.',
    ),
    vitalSigns: t('vitalSigns', 'Signos vitales y antropometría'),
    bloodPressure: t('bloodPressure', 'Presión arterial'),
    temperature: t('temperature', 'Temperatura'),
    oxygenSaturation: t('oxygenSaturation', 'Saturación de oxígeno'),
    weight: t('weight', 'Peso'),
    height: t('height', 'Talla'),
    pulse: t('pulse', 'Pulso'),
    respiratoryRate: t('respiratoryRate', 'Frecuencia respiratoria'),
    bmi: t('bmi', 'IMC'),
    anamnesis: t('anamnesis', 'Anamnesis'),
    chiefComplaint: t('chiefComplaint', 'Motivo de consulta'),
    illnessDuration: t('illnessDuration', 'Tiempo de enfermedad'),
    onsetType: t('onsetType', 'Forma de inicio'),
    course: t('course', 'Curso'),
    currentIllness: t('currentIllness', 'Enfermedad actual'),
    biologicalFunctions: t('biologicalFunctions', 'Funciones biológicas'),
    appetite: t('appetite', 'Apetito'),
    thirst: t('thirst', 'Sed'),
    sleep: t('sleep', 'Sueño'),
    mood: t('mood', 'Estado de ánimo'),
    urine: t('urine', 'Orina'),
    bowelMovements: t('bowelMovements', 'Deposiciones'),
    physicalExam: t('physicalExam', 'Examen físico'),
    generalCondition: t('generalCondition', 'Estado general'),
    consciousnessStatus: t('consciousnessStatus', 'Conciencia y orientación'),
    skinAndAppendages: t('skinAndAppendages', 'Piel y faneras'),
    headAndNeck: t('headAndNeck', 'Cabeza y cuello'),
    respiratorySystem: t('respiratorySystem', 'Aparato respiratorio'),
    cardiovascularSystem: t('cardiovascularSystem', 'Aparato cardiovascular'),
    abdomenAndDigestiveSystem: t('abdomenAndDigestiveSystem', 'Abdomen'),
    genitourinarySystem: t('genitourinarySystem', 'Genito urinario'),
    musculoskeletalAndExtremities: t('musculoskeletalAndExtremities', 'Aparato locomotor y extremidades'),
    neurologicalExam: t('neurologicalExam', 'Neurológico'),
    otherObjectiveFindings: t('otherObjectiveFindings', 'Resumen regional y otros hallazgos objetivos'),
    diagnoses: t('diagnosesTitle', 'Diagnósticos'),
    diagnosisType: t('diagnosisType', 'Tipo'),
    presumptive: t('presumptive', 'Presuntivo'),
    definitive: t('definitive', 'Definitivo'),
    repeat: t('repeat', 'Repetitivo'),
    treatmentPlan: t('treatmentPlan', 'Plan de tratamiento'),
    therapeuticIndications: t('therapeuticIndications', 'Indicaciones terapéuticas'),
    procedures: t('procedures', 'Procedimientos'),
    referral: t('referral', 'Referencia'),
    nextAppointment: t('outpatientPatientInstructionsControlDate', 'Fecha de control indicada'),
    legacyLabOrders: t('auxiliaryExams', 'Exámenes auxiliares registrados'),
    legacyPrescriptions: t('prescriptions', 'Prescripciones registradas'),
    medications: t('medicationOrders', 'Órdenes de medicamentos'),
    medicationAsNeeded: t('outpatientMedicationAsNeeded', 'Según necesidad (PRN)'),
    medicationAsNeededReasonMissing: t(
      'outpatientMedicationAsNeededReasonMissing',
      'Según necesidad (PRN; motivo no registrado)',
    ),
    medicationIndication: t('outpatientMedicationIndication', 'Indicación'),
    medicationNumberOfRefills: t('outpatientMedicationNumberOfRefills', 'Número de renovaciones'),
    laboratoryOrders: t('laboratoryOrders', 'Órdenes de laboratorio'),
    laboratoryResult: t('laboratoryResult', 'Resultado'),
    otherOrders: t('otherOrders', 'Otras órdenes'),
    signatureAndStamp: t('outpatientSummarySignatureAndStamp', 'Firma y sello manual del profesional responsable'),
    generatedAt: t('generatedAt', 'Generado'),
    page: t('page', 'Página'),
    disclaimer: t(
      'outpatientSummaryDisclaimer',
      'Resumen de una atención ambulatoria generado desde el registro clínico electrónico. No es un documento de alta hospitalaria ni reemplaza la firma o certificación institucional cuando corresponda.',
    ),
  };
}

function getPatientInstructionsLabels(
  t: TFunction,
  includesIndicatedFollowUpDate: boolean,
): OutpatientPatientInstructionsPdfLabels {
  const documentDisclaimer = t(
    'outpatientPatientInstructionsDisclaimer',
    'Hoja informativa generada desde el registro clínico electrónico de esta atención ambulatoria. Debe ser revisada, firmada y sellada por el profesional responsable antes de entregarla al paciente. No sustituye una receta médica o electrónica válida para dispensación.',
  );
  return {
    title: t('outpatientPatientInstructions', 'Indicaciones para el paciente'),
    patient: t('patient', 'Paciente'),
    identifiers: t('identifiers', 'Identificadores'),
    careDetails: t('outpatientPatientInstructionsCareDetails', 'Datos de la atención'),
    visitDate: t('visitDate', 'Fecha y hora de atención'),
    location: t('location', 'Lugar de atención'),
    professional: t('responsibleHealthProfessional', 'Personal de salud responsable'),
    responsibleProfessionalMissing: t(
      'responsibleProfessionalMissingForPrint',
      'No registrado — completar manualmente',
    ),
    professionalRegistration: t('professionalRegistration', 'N.° de colegiatura'),
    professionalRegistrationMissing: t(
      'professionalRegistrationMissingForPrint',
      'No registrado — completar manualmente',
    ),
    clinicalEncounterDateMissing: t(
      'clinicalEncounterDateMissingForPrint',
      'No registrada — verificar historia clínica',
    ),
    incompleteClinicalRecordWarning: t(
      'outpatientIncompleteClinicalRecordPrintWarning',
      'ADVERTENCIA: registro clínico histórico o incompleto. No fue posible verificar íntegramente un único encuentro clínico, diagnóstico principal CIE-10 y profesional responsable. Revise y complete los datos manuales antes de firmar o entregar.',
    ),
    instructions: t('outpatientPatientInstructionsSection', 'Indicaciones'),
    scheduledAppointment: t('outpatientPatientInstructionsScheduledAppointment', 'Próxima cita programada'),
    scheduledAppointmentDate: t('outpatientPatientInstructionsScheduledAppointmentDate', 'Fecha y hora'),
    scheduledAppointmentService: t('outpatientPatientInstructionsScheduledAppointmentService', 'Servicio'),
    scheduledAppointmentLocation: t('outpatientPatientInstructionsScheduledAppointmentLocation', 'Lugar'),
    scheduledAppointmentProfessional: t('outpatientPatientInstructionsScheduledAppointmentProfessional', 'Profesional'),
    indicatedFollowUpDate: t('outpatientPatientInstructionsControlDate', 'Fecha de control indicada'),
    therapeuticIndications: t('therapeuticIndications', 'Indicaciones terapéuticas'),
    medications: t('outpatientPatientMedications', 'Medicamentos indicados'),
    legacyPrescriptions: t('outpatientPatientMedications', 'Medicamentos indicados'),
    medicationAsNeeded: t('outpatientMedicationAsNeeded', 'Según necesidad (PRN)'),
    medicationAsNeededReasonMissing: t(
      'outpatientMedicationAsNeededReasonMissing',
      'Según necesidad (PRN; motivo no registrado)',
    ),
    medicationIndication: t('outpatientMedicationIndication', 'Indicación'),
    medicationNumberOfRefills: t('outpatientMedicationNumberOfRefills', 'Número de renovaciones'),
    signatureAndStamp: t(
      'outpatientPatientInstructionsSignatureAndStamp',
      'Firma, sello y N.° de colegiatura del profesional responsable',
    ),
    generatedAt: t('generatedAt', 'Generado'),
    page: t('page', 'Página'),
    followUpDateDisclaimer: includesIndicatedFollowUpDate
      ? `${t(
          'outpatientPatientInstructionsControlDateNotice',
          'La fecha de control indicada no confirma una cita programada. Confirme la reserva con el establecimiento de salud.',
        )} ${documentDisclaimer}`
      : documentDisclaimer,
  };
}

function getRecetaUnicaLabels(t: TFunction): OutpatientRecetaUnicaPdfLabels {
  return {
    title: t('recetaUnicaTitle', 'Receta Única Estandarizada'),
    pharmacyCopy: t('recetaUnicaPharmacyCopy', 'Ejemplar para farmacia'),
    patientCopy: t('recetaUnicaPatientCopy', 'Ejemplar para el paciente — Indicaciones'),
    prescriptionNumber: t('recetaUnicaNumber', 'Receta N.º'),
    issuedAt: t('recetaUnicaIssuedAt', 'Fecha de emisión'),
    validUntil: t('recetaUnicaValidUntil', 'Válida hasta'),
    patient: t('patient', 'Paciente'),
    identifiers: t('identifiers', 'Identificadores'),
    birthDate: t('birthDate', 'Fecha de nacimiento'),
    diagnoses: t('recetaUnicaDiagnoses', 'Diagnósticos (CIE-10)'),
    presumptive: t('presumptive', 'Presuntivo'),
    definitive: t('definitive', 'Definitivo'),
    repeat: t('repeat', 'Repetitivo'),
    medications: t('recetaUnicaMedications', 'Medicamentos prescritos'),
    visitDate: t('visitDate', 'Fecha y hora de atención'),
    location: t('location', 'Lugar de atención'),
    professional: t('responsibleProfessional', 'Personal de salud responsable'),
    collegiateNumber: t('collegiateNumber', 'N.º de colegiatura'),
    medicationAsNeeded: t('outpatientMedicationAsNeeded', 'Según necesidad (PRN)'),
    medicationAsNeededReasonMissing: t(
      'outpatientMedicationAsNeededReasonMissing',
      'Según necesidad (PRN; motivo no registrado)',
    ),
    medicationIndication: t('outpatientMedicationIndication', 'Indicación'),
    medicationNumberOfRefills: t('outpatientMedicationNumberOfRefills', 'Número de renovaciones'),
    indicatedFollowUpDate: t('outpatientPatientInstructionsControlDate', 'Fecha de control indicada'),
    therapeuticIndications: t('therapeuticIndications', 'Indicaciones terapéuticas'),
    signatureAndStamp: t(
      'outpatientPatientInstructionsSignatureAndStamp',
      'Firma, sello y N.° de colegiatura del profesional responsable',
    ),
    validOnlySignedLegend: t(
      'recetaUnicaValidOnlySigned',
      'Válida únicamente con la firma y el sello manuscritos del profesional prescriptor.',
    ),
    generatedAt: t('generatedAt', 'Generado'),
    page: t('page', 'Página'),
    disclaimer: t(
      'recetaUnicaDisclaimer',
      'Documento numerado por el sistema del establecimiento; la emisión queda registrada en el servidor. No válido para sustancias controladas, que requieren recetario especial.',
    ),
  };
}

const OutpatientVisitSummaryDownload: React.FC<OutpatientVisitSummaryDownloadProps> = ({
  patientUuid,
  onNavigateToTab,
  historicalVisitUuid,
}) => {
  const { t, i18n } = useTranslation(moduleName);
  const config = useConfig<ConfigObject>();
  const session = useSession();
  const isHistorical = historicalVisitUuid !== undefined;
  const sessionLocationUuid = isHistorical ? null : (session?.sessionLocation?.uuid ?? null);
  const facilityIdentity = useOutpatientFacilityIdentity({
    sessionLocationUuid,
    fallbackLocationUuid: config.outpatientDocumentFacilityLocationUuid,
    phoneAttributeTypeUuid: config.outpatientDocumentFacilityPhoneAttributeTypeUuid,
    ipressCodeAttributeTypeUuid: config.outpatientDocumentFacilityIpressCodeAttributeTypeUuid,
    fallbackAddress: config.outpatientDocumentFacilityAddress,
    fallbackPhone: config.outpatientDocumentFacilityPhone,
    fallbackIpressCode: config.referralOriginRenaesCode,
  });
  const isWaitingForFacilityMetadata = !isHistorical && facilityIdentity.isLoading;
  const facilityIdentityFingerprint = isHistorical
    ? null
    : JSON.stringify([
        session?.sessionLocation?.display ?? null,
        facilityIdentity.facilityAddress,
        facilityIdentity.facilityPhone,
        facilityIdentity.facilityIpressCode,
      ]);
  const { patient, isLoading: isPatientLoading, error: patientError } = usePatient(patientUuid);
  const { requireAmbulatoryVisit, verifiedAmbulatoryVisitUuid } = useAmbulatoryVisitGuard({
    patientUuid,
    ambulatoryVisitTypeUuid: config.visitTypes.ambulatory,
  });
  const documentVisitUuid = isHistorical ? historicalVisitUuid : verifiedAmbulatoryVisitUuid;
  const documentMode = isHistorical ? 'historical' : 'current';
  const historicalNotice = t(
    'outpatientHistoricalDocumentNotice',
    'Copia informativa de una consulta finalizada, generada con los datos disponibles en su registro. No acredita un tratamiento vigente ni reproduce un documento emitido previamente.',
  );
  const [generationTarget, setGenerationTarget] = useState<GenerationTarget | null>(null);
  const generationInProgressRef = useRef(false);
  const generationEpochRef = useRef(0);
  const activeGenerationAbortControllerRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);
  const activePatientUuidRef = useRef(patientUuid);
  const activeVisitUuidRef = useRef(documentVisitUuid);
  const activeSessionLocationUuidRef = useRef(sessionLocationUuid);
  const activeFacilityIdentityFingerprintRef = useRef(facilityIdentityFingerprint);

  useLayoutEffect(() => {
    activeGenerationAbortControllerRef.current?.abort();
    activeGenerationAbortControllerRef.current = null;
    activePatientUuidRef.current = patientUuid;
    activeVisitUuidRef.current = documentVisitUuid;
    activeSessionLocationUuidRef.current = sessionLocationUuid;
    activeFacilityIdentityFingerprintRef.current = facilityIdentityFingerprint;
    generationEpochRef.current += 1;
    generationInProgressRef.current = false;
    setGenerationTarget(null);
  }, [facilityIdentityFingerprint, patientUuid, sessionLocationUuid, documentVisitUuid]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      activeGenerationAbortControllerRef.current?.abort();
      activeGenerationAbortControllerRef.current = null;
      mountedRef.current = false;
      generationEpochRef.current += 1;
      generationInProgressRef.current = false;
    };
  }, []);

  /**
   * A document that cannot be produced opens a modal, not a snackbar: the toast
   * fades and a print button that appears to do nothing reads as broken. The
   * warnings that still produce a document stay as snackbars.
   */
  const showBlockedDocument = useCallback(
    (
      title: string,
      {
        description,
        requirements = [],
      }: {
        description?: string;
        requirements?: OutpatientDocumentRequirement[];
      } = {},
    ) => {
      const dispose = showModal('outpatient-missing-document-data-dialog', {
        closeModal: () => dispose(),
        title,
        description,
        requirements,
        onNavigateToTab,
      });
    },
    [onNavigateToTab],
  );

  const showClinicalRecordWarning = useCallback(
    (summary: OutpatientVisitSummary) => {
      if (summary.clinicalRecordCompleteness !== 'canonical-complete') {
        showSnackbar({
          isLowContrast: false,
          kind: 'warning',
          title: t('outpatientIncompleteClinicalRecord', 'Registro clínico histórico o incompleto'),
          subtitle: t(
            'outpatientIncompleteClinicalRecordWarning',
            'El documento se generará como informativo, con una advertencia y campos pendientes para verificación manual antes de firmar o entregar.',
          ),
        });
        return;
      }
      if (!summary.responsibleProfessionalRegistration) {
        showSnackbar({
          isLowContrast: false,
          kind: 'warning',
          title: t('professionalRegistrationMissing', 'Colegiatura no registrada'),
          subtitle: t(
            'professionalRegistrationMissingPrintWarning',
            'El PDF se generará con la colegiatura pendiente para completarla manualmente antes de firmar y entregar.',
          ),
        });
      }
    },
    [t],
  );

  const getErrorTitle = useCallback(
    (target: GenerationTarget) =>
      target === 'patient-instructions'
        ? t('outpatientPatientInstructionsError', 'No se pudo generar el PDF de indicaciones')
        : target === 'receta-unica'
          ? t('recetaUnicaError', 'No se pudo emitir la Receta Única')
          : t('outpatientSummaryDownloadError', 'No se pudo descargar el resumen de atención'),
    [t],
  );

  const loadVerifiedSummary = useCallback(
    async (target: GenerationTarget): Promise<VerifiedOutpatientSummary | null> => {
      const visit = isHistorical ? { uuid: historicalVisitUuid } : requireAmbulatoryVisit();
      if (!visit) return null;
      const errorTitle = getErrorTitle(target);
      if (isPatientLoading) {
        showBlockedDocument(errorTitle, {
          description: t('outpatientSummaryPatientPending', 'Los datos del paciente todavía se están verificando.'),
        });
        return null;
      }
      if (patientError || !patient) {
        showBlockedDocument(errorTitle, {
          description: t('outpatientSummaryPatientError', 'No se pudo verificar la identidad del paciente.'),
        });
        return null;
      }

      const summaryPatient = toSummaryPatient(patient);
      if (!summaryPatient || summaryPatient.uuid.toLowerCase() !== patientUuid.toLowerCase()) {
        showBlockedDocument(errorTitle, {
          description: t('outpatientSummaryPatientMismatch', 'La identidad del paciente no coincide con la visita.'),
        });
        return null;
      }

      const genderLabels: Record<string, string> = {
        female: t('female', 'Femenino'),
        male: t('male', 'Masculino'),
        other: t('other', 'Otro'),
        unknown: t('unknown', 'No especificado'),
      };
      summaryPatient.gender = genderLabels[summaryPatient.gender ?? ''] ?? summaryPatient.gender;

      const source = await fetchOutpatientVisitSummarySource(visit.uuid);
      if (
        isHistorical &&
        (!source.stopDatetime ||
          !Number.isFinite(Date.parse(source.startDatetime ?? '')) ||
          !Number.isFinite(Date.parse(source.stopDatetime)) ||
          Date.parse(source.stopDatetime) < Date.parse(source.startDatetime ?? ''))
      ) {
        throw new Error('The selected historical visit is not finalized.');
      }
      const summary = buildOutpatientVisitSummary({
        source,
        expectedVisitUuid: visit.uuid,
        expectedPatientUuid: patientUuid,
        expectedVisitTypeUuid: config.visitTypes.ambulatory,
        patient: summaryPatient,
        facilityName:
          (isHistorical ? source.location?.display : session?.sessionLocation?.display) ??
          t('healthFacility', 'Establecimiento de salud'),
        facilityAddress: isHistorical ? null : facilityIdentity.facilityAddress,
        facilityPhone: isHistorical ? null : facilityIdentity.facilityPhone,
        facilityIpressCode: isHistorical ? null : facilityIdentity.facilityIpressCode,
        professionalRegistrationProviderAttributeTypeUuid: config.professionalRegistrationProviderAttributeTypeUuid,
        clinicianEncounterRoleUuid: config.clinicianEncounterRoleUuid,
        responsibleEncounterTypeUuid: config.encounterTypes.visitNote,
        responsibleFormUuid: config.formsList.visitNoteFormUuid,
        concepts: config.concepts,
      });
      return {
        linkedAppointmentUuids: getLinkedAppointmentUuids(source, config.appointmentVisitAttributeTypeUuid),
        summary,
      };
    },
    [
      config.appointmentVisitAttributeTypeUuid,
      config.clinicianEncounterRoleUuid,
      config.concepts,
      config.encounterTypes.visitNote,
      config.formsList.visitNoteFormUuid,
      config.professionalRegistrationProviderAttributeTypeUuid,
      config.visitTypes.ambulatory,
      facilityIdentity.facilityAddress,
      facilityIdentity.facilityIpressCode,
      facilityIdentity.facilityPhone,
      getErrorTitle,
      isPatientLoading,
      isHistorical,
      historicalVisitUuid,
      patient,
      patientError,
      patientUuid,
      requireAmbulatoryVisit,
      session?.sessionLocation?.display,
      showBlockedDocument,
      t,
    ],
  );

  const runWithSummary = useCallback(
    async (
      target: GenerationTarget,
      action: (
        summary: OutpatientVisitSummary,
        linkedAppointmentUuids: string[],
        isCurrent: IsGenerationCurrent,
        signal: AbortSignal,
      ) => Promise<void>,
    ) => {
      if (generationInProgressRef.current) return;
      activeGenerationAbortControllerRef.current?.abort();
      const operationPatientUuid = patientUuid;
      const operationVisitUuid = documentVisitUuid;
      const operationSessionLocationUuid = sessionLocationUuid;
      const operationFacilityIdentityFingerprint = facilityIdentityFingerprint;
      const operationAbortController = new AbortController();
      const operationEpoch = generationEpochRef.current + 1;
      generationEpochRef.current = operationEpoch;
      activeGenerationAbortControllerRef.current = operationAbortController;
      const isCurrent = () =>
        mountedRef.current &&
        !operationAbortController.signal.aborted &&
        activePatientUuidRef.current === operationPatientUuid &&
        activeVisitUuidRef.current === operationVisitUuid &&
        activeSessionLocationUuidRef.current === operationSessionLocationUuid &&
        activeFacilityIdentityFingerprintRef.current === operationFacilityIdentityFingerprint &&
        generationEpochRef.current === operationEpoch;
      generationInProgressRef.current = true;
      setGenerationTarget(target);
      try {
        const verifiedSummary = await loadVerifiedSummary(target);
        if (verifiedSummary && isCurrent()) {
          await action(
            verifiedSummary.summary,
            verifiedSummary.linkedAppointmentUuids,
            isCurrent,
            operationAbortController.signal,
          );
        }
      } catch (error) {
        if (!isCurrent()) return;
        createErrorHandler()(error);
        const unsupportedCharacterMessage =
          error instanceof Error && error.name === 'OutpatientPdfUnsupportedCharacterError'
            ? t(
                'outpatientPdfUnsupportedCharacters',
                'El documento contiene caracteres que no se pueden representar con seguridad. Revise el texto registrado o contacte a soporte.',
              )
            : null;
        showBlockedDocument(getErrorTitle(target), {
          description:
            unsupportedCharacterMessage ??
            (target === 'patient-instructions'
              ? t(
                  'outpatientPatientInstructionsGenerationError',
                  'No se pudo verificar o generar el PDF de indicaciones. Recargue e intente nuevamente.',
                )
              : t(
                  'outpatientSummaryGenerationError',
                  'No se pudo verificar o generar el resumen de esta atención. Recargue e intente nuevamente.',
                )),
        });
      } finally {
        if (isCurrent()) {
          generationInProgressRef.current = false;
          setGenerationTarget(null);
        }
      }
    },
    [
      facilityIdentityFingerprint,
      getErrorTitle,
      loadVerifiedSummary,
      patientUuid,
      sessionLocationUuid,
      showBlockedDocument,
      t,
      documentVisitUuid,
    ],
  );

  const handleDownload = useCallback(() => {
    return runWithSummary('visit-summary', async (summary, _linkedAppointmentUuids, isCurrent) => {
      const missingSummaryRequirements = getMissingVisitSummaryRequirements(summary);
      if (missingSummaryRequirements.length) {
        if (!isCurrent()) return;
        showBlockedDocument(getErrorTitle('visit-summary'), {
          description: t(
            'outpatientSummaryNoClinicalData',
            'Esta atención todavía no tiene información clínica suficiente para generar el resumen.',
          ),
          requirements: missingSummaryRequirements,
        });
        return;
      }

      showClinicalRecordWarning(summary);

      const labels = getVisitSummaryLabels(t);
      if (isHistorical) labels.disclaimer = historicalNotice;
      const bytes = await createOutpatientVisitSummaryPdf(summary, labels, i18n.language || 'es-PE');
      if (!isCurrent()) return;
      downloadOutpatientVisitSummaryPdf(
        bytes,
        createOutpatientVisitSummaryFileName(
          summary.visitUuid,
          summary.clinicalEncounterDatetime ?? summary.visitStart,
        ),
      );
      showSnackbar({
        isLowContrast: true,
        kind: 'success',
        title: t('outpatientSummaryDownloaded', 'Resumen descargado'),
        subtitle: t(
          'outpatientSummaryDownloadedSubtitle',
          'El resumen de esta atención se generó localmente en formato PDF.',
        ),
      });
    });
  }, [
    getErrorTitle,
    historicalNotice,
    isHistorical,
    i18n.language,
    runWithSummary,
    showBlockedDocument,
    showClinicalRecordWarning,
    t,
  ]);

  const handlePrintPatientInstructions = useCallback(() => {
    return runWithSummary('patient-instructions', async (summary, linkedAppointmentUuids, isCurrent, signal) => {
      let scheduledAppointment = null;
      try {
        scheduledAppointment = isHistorical
          ? null
          : await fetchNextScheduledAppointment(patientUuid, {
              excludedAppointmentUuids: linkedAppointmentUuids,
            });
      } catch (error) {
        if (!isCurrent()) return;
        createErrorHandler()(error);
        showSnackbar({
          isLowContrast: false,
          kind: 'warning',
          title: t('outpatientScheduledAppointmentUnavailable', 'No se pudo verificar la cita programada'),
          subtitle: t(
            'outpatientScheduledAppointmentUnavailableSubtitle',
            'La próxima cita no se incluirá en el PDF. Verifíquela en Agenda antes de entregar el documento.',
          ),
        });
      }

      if (!isCurrent()) return;
      scheduledAppointment = isUpcomingScheduledAppointment(scheduledAppointment) ? scheduledAppointment : null;

      const missingInstructions = getMissingPatientInstructionsRequirements(
        summary,
        scheduledAppointment,
        documentMode,
      );
      if (missingInstructions.length) {
        showBlockedDocument(getErrorTitle('patient-instructions'), {
          requirements: missingInstructions,
        });
        return;
      }

      showClinicalRecordWarning(summary);

      const fileName = createOutpatientPatientInstructionsFileName(
        summary.visitUuid,
        summary.clinicalEncounterDatetime ?? summary.visitStart,
      );
      const labels = getPatientInstructionsLabels(t, Boolean(summary.treatment?.nextAppointment?.trim()));
      if (isHistorical) {
        labels.title = t('outpatientHistoricalInstructions', 'Indicaciones registradas en esta consulta');
        labels.followUpDateDisclaimer = historicalNotice;
        labels.medications = t('outpatientHistoricalMedications', 'Medicamentos registrados');
        labels.legacyPrescriptions = labels.medications;
      }
      let bytes = await createOutpatientPatientInstructionsPdf(
        summary,
        labels,
        i18n.language || 'es-PE',
        scheduledAppointment,
        documentMode,
      );
      if (!isCurrent()) return;
      if (scheduledAppointment && !isUpcomingScheduledAppointment(scheduledAppointment)) {
        scheduledAppointment = null;
        const missingWithoutAppointment = getMissingPatientInstructionsRequirements(summary, null);
        if (missingWithoutAppointment.length) {
          showBlockedDocument(getErrorTitle('patient-instructions'), {
            requirements: missingWithoutAppointment,
          });
          return;
        }
        bytes = await createOutpatientPatientInstructionsPdf(
          summary,
          getPatientInstructionsLabels(t, Boolean(summary.treatment?.nextAppointment?.trim())),
          i18n.language || 'es-PE',
          null,
          documentMode,
        );
        if (!isCurrent()) return;
      }
      let outcome = await printPdfBytes(bytes, fileName, {
        signal,
        isContentCurrent: scheduledAppointment ? () => isUpcomingScheduledAppointment(scheduledAppointment) : undefined,
      });
      if (!isCurrent()) return;
      if (outcome === 'content-stale' && scheduledAppointment) {
        scheduledAppointment = null;
        const missingWithoutAppointment = getMissingPatientInstructionsRequirements(summary, null);
        if (missingWithoutAppointment.length) {
          showBlockedDocument(getErrorTitle('patient-instructions'), {
            requirements: missingWithoutAppointment,
          });
          return;
        }
        bytes = await createOutpatientPatientInstructionsPdf(
          summary,
          getPatientInstructionsLabels(t, Boolean(summary.treatment?.nextAppointment?.trim())),
          i18n.language || 'es-PE',
          null,
          documentMode,
        );
        if (!isCurrent()) return;
        outcome = await printPdfBytes(bytes, fileName, { signal });
        if (!isCurrent()) return;
      }
      if (outcome === 'cancelled' || outcome === 'content-stale') return;
      showSnackbar({
        isLowContrast: true,
        kind: 'success',
        title: t('outpatientPatientInstructionsReady', 'Indicaciones listas'),
        subtitle:
          outcome === 'print-requested'
            ? t(
                'outpatientPatientInstructionsPrintOpened',
                'Se solicitó abrir el PDF de indicaciones en el diálogo de impresión.',
              )
            : t(
                'outpatientPatientInstructionsDownloaded',
                'No se pudo usar el visor de impresión integrado; se descargó el mismo PDF para imprimirlo.',
              ),
      });
    });
  }, [
    documentMode,
    getErrorTitle,
    historicalNotice,
    isHistorical,
    i18n.language,
    patientUuid,
    runWithSummary,
    showBlockedDocument,
    showClinicalRecordWarning,
    t,
  ]);

  // Un frontend nuevo puede convivir con una configuración desplegada que aún
  // no declara el bloque: sin fuente configurada la emisión queda apagada.
  const recetaUnicaConfig = config.recetaUnica ?? {
    identifierSourceUuid: '',
    validityDays: 3,
    collegiateNumberProviderAttributeTypeUuid: '',
  };
  const handlePrintRecetaUnica = useCallback(() => {
    return runWithSummary('receta-unica', async (summary, _linkedAppointmentUuids, isCurrent, signal) => {
      const missingRecetaRequirements = getMissingRecetaUnicaRequirements(summary);
      if (missingRecetaRequirements.length) {
        showBlockedDocument(getErrorTitle('receta-unica'), {
          requirements: missingRecetaRequirements,
        });
        return;
      }

      // Numeración y fecha DEL SERVIDOR. Sin ellas no hay receta: se aborta y
      // queda disponible la hoja informativa. Nunca degradar a numeración
      // local: dos laptops sin red acuñarían duplicados.
      let emission: Awaited<ReturnType<typeof generateRecetaUnicaNumber>>;
      try {
        emission = await generateRecetaUnicaNumber(
          recetaUnicaConfig.identifierSourceUuid,
          `receta-unica visita:${summary.visitUuid} paciente:${patientUuid}`,
          recetaUnicaConfig.validityDays,
          signal,
        );
      } catch (error) {
        if (!isCurrent()) return;
        createErrorHandler()(error);
        showBlockedDocument(getErrorTitle('receta-unica'), {
          description: t(
            'recetaUnicaNumberUnavailable',
            'El servidor no entregó la numeración. Sin correlativo auditado no se emite la Receta Única; entregue la hoja de indicaciones informativa.',
          ),
        });
        return;
      }
      if (!isCurrent()) return;

      const bytes = await createOutpatientRecetaUnicaPdf(summary, getRecetaUnicaLabels(t), i18n.language || 'es-PE', {
        number: emission.number,
        issuedAt: emission.issuedAt,
        validUntil: emission.validUntil,
      });
      if (!isCurrent()) return;
      const outcome = await printPdfBytes(
        bytes,
        createOutpatientRecetaUnicaFileName(emission.number, summary.clinicalEncounterDatetime ?? summary.visitStart),
        { signal },
      );
      if (!isCurrent()) return;
      if (outcome === 'cancelled' || outcome === 'content-stale') return;
      showSnackbar({
        isLowContrast: true,
        kind: 'success',
        title: t('recetaUnicaReady', 'Receta Única emitida'),
        subtitle: t('recetaUnicaReadySubtitle', 'Receta N.º {{number}}. La emisión quedó registrada en el servidor.', {
          number: emission.number,
        }),
      });
    });
  }, [
    getErrorTitle,
    i18n.language,
    patientUuid,
    recetaUnicaConfig.identifierSourceUuid,
    recetaUnicaConfig.validityDays,
    runWithSummary,
    showBlockedDocument,
    t,
  ]);

  const printLabel = t('printOutpatientPatientInstructions', 'Imprimir indicaciones');
  const downloadLabel = t('downloadOutpatientCareReport', 'Descargar resumen de esta atención');
  const isGenerating = generationTarget !== null;
  const documentActionsDisabled = isGenerating || isWaitingForFacilityMetadata;

  return (
    <div
      className={styles.dashboardActions}
      role="group"
      aria-label={t('outpatientDocumentActions', 'Documentos de la atención ambulatoria')}
      aria-busy={documentActionsDisabled}
    >
      <Button
        kind="tertiary"
        size="sm"
        renderIcon={Printer}
        disabled={documentActionsDisabled}
        onClick={handlePrintPatientInstructions}
        aria-label={printLabel}
      >
        {generationTarget === 'patient-instructions'
          ? t('generatingOutpatientPatientInstructions', 'Generando indicaciones…')
          : printLabel}
      </Button>
      {!isHistorical && recetaUnicaConfig.identifierSourceUuid ? (
        <Button
          kind="tertiary"
          size="sm"
          renderIcon={Printer}
          disabled={documentActionsDisabled}
          onClick={handlePrintRecetaUnica}
          aria-label={t('printRecetaUnica', 'Emitir Receta Única')}
        >
          {generationTarget === 'receta-unica'
            ? t('generatingRecetaUnica', 'Emitiendo receta…')
            : t('printRecetaUnica', 'Emitir Receta Única')}
        </Button>
      ) : null}
      <Button
        kind="ghost"
        size="sm"
        renderIcon={Download}
        disabled={documentActionsDisabled}
        onClick={handleDownload}
        aria-label={downloadLabel}
      >
        {generationTarget === 'visit-summary'
          ? t('generatingOutpatientCareReport', 'Generando resumen…')
          : downloadLabel}
      </Button>
    </div>
  );
};

export default OutpatientVisitSummaryDownload;
