import { useTranslation } from 'react-i18next';
import type { Destination, DiagnosisType, ExitCondition, NoteText } from './attention-note';

/** How each part of a note is named, in the form and in the notes that are already saved. */
export function useNoteLabels() {
  const { t } = useTranslation();

  const texts: Record<NoteText, string> = {
    visitReason: t('visitReason', 'Motivo de consulta'),
    illnessDuration: t('illnessDuration', 'Tiempo de enfermedad'),
    symptoms: t('symptoms', 'Signos y síntomas principales'),
    illnessAccount: t('illnessAccount', 'Relato cronológico'),
    history: t('history', 'Antecedentes'),
    generalCondition: t('generalCondition', 'Estado general'),
    consciousness: t('consciousness', 'Conciencia y orientación'),
    skin: t('skin', 'Piel y anexos'),
    physicalExam: t('physicalExam', 'Examen físico'),
    subjective: t('subjective', 'Apreciación subjetiva'),
    objective: t('objective', 'Apreciación objetiva'),
    diagnoses: t('diagnoses', 'Diagnósticos'),
    auxiliaryExams: t('auxiliaryExams', 'Exámenes auxiliares'),
    workPlan: t('workPlan', 'Plan de trabajo'),
    treatment: t('treatment', 'Tratamiento'),
    destination: t('destination', 'Destino'),
    referralFacility: t('referralFacility', 'Establecimiento de destino'),
    dischargeInstructions: t('dischargeInstructions', 'Indicaciones de alta'),
  };

  const diagnosisTypes: Record<DiagnosisType, string> = {
    presumptive: t('presumptive', 'Presuntivo'),
    definitive: t('definitive', 'Definitivo'),
    repeated: t('repeated', 'Repetitivo'),
  };

  const exitConditions: Record<ExitCondition, string> = {
    cured: t('cured', 'Curada'),
    improved: t('improved', 'Mejorada'),
    notTreated: t('notTreated', 'No tratada'),
    referred: t('referred', 'Referida'),
    atOwnRequest: t('atOwnRequest', 'A su solicitud'),
    escaped: t('escaped', 'Fugada'),
    deceased: t('deceased', 'Fallecida'),
  };

  const destinations: Record<Destination, string> = {
    discharge: t('medicalDischarge', 'Alta médica'),
    hospitalization: t('hospitalization', 'Hospitalización'),
    surgery: t('surgery', 'Centro quirúrgico'),
    referral: t('referralToAnotherFacility', 'Referencia a otro establecimiento'),
    voluntaryDischarge: t('voluntaryDischarge', 'Retiro voluntario'),
    escape: t('escape', 'Fuga'),
    death: t('death', 'Fallecimiento'),
  };

  return {
    destinations,
    diagnosisTypes,
    exitCondition: t('exitCondition', 'Condición al salir'),
    exitConditions,
    texts,
  };
}
