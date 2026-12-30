import { useTranslation } from 'react-i18next';
import type { NoteTextFieldProps } from './note-text-field.component';

interface NoteSection {
  fields: Array<NoteTextFieldProps>;
  title: string;
}

/**
 * What is asked before and after the diagnoses. The first note has what NTS 139-MINSA/2018/DGAIN (Anexo 7) asks
 * for in an emergency record. The next ones have what an evolution needs.
 */
export function useNoteSections(isFirstNote: boolean): {
  afterDiagnoses: Array<NoteSection>;
  beforeDiagnoses: Array<NoteSection>;
} {
  const { t } = useTranslation();

  if (!isFirstNote) {
    return {
      beforeDiagnoses: [
        {
          title: t('evolution', 'Evolución'),
          fields: [
            { name: 'subjective', helperText: t('subjectiveHelp', 'Lo que refiere el paciente o su familia.') },
            { name: 'objective', helperText: t('objectiveHelp', 'Lo que encuentra al examinarlo.') },
            { name: 'auxiliaryExams', helperText: t('examsHelp', 'Resultados y su interpretación.') },
          ],
        },
      ],
      afterDiagnoses: [
        {
          title: t('treatmentAndPlan', 'Tratamiento y plan'),
          fields: [
            {
              name: 'treatment',
              helperText: t('evolutionTreatmentHelp', 'Lo que recibió, cómo respondió y su dieta.'),
            },
            { name: 'workPlan' },
          ],
        },
      ],
    };
  }

  return {
    beforeDiagnoses: [
      {
        title: t('anamnesis', 'Anamnesis'),
        fields: [
          {
            name: 'visitReason',
            requiredText: t('writeVisitReason', 'Escriba el motivo de consulta.'),
            rows: 1,
          },
          {
            name: 'illnessDuration',
            requiredText: t('writeIllnessDuration', 'Escriba el tiempo de enfermedad.'),
            rows: 1,
          },
          { name: 'symptoms', requiredText: t('writeSymptoms', 'Escriba los signos y síntomas.') },
          { name: 'illnessAccount', isOptional: true },
          {
            name: 'history',
            helperText: t(
              'historyHelp',
              'Alergias, enfermedades, medicamentos y cirugías. Si no tiene, escriba: Niega.',
            ),
            requiredText: t('writeHistory', 'Escriba los antecedentes.'),
          },
        ],
      },
      {
        title: t('clinicalExam', 'Examen clínico'),
        fields: [
          {
            name: 'generalCondition',
            helperText: t('generalConditionHelp', 'Con la hidratación y la nutrición.'),
            isOptional: true,
          },
          { name: 'consciousness', isOptional: true, rows: 1 },
          { name: 'skin', isOptional: true, rows: 1 },
          { name: 'physicalExam', requiredText: t('writePhysicalExam', 'Escriba el examen físico.') },
        ],
      },
    ],
    afterDiagnoses: [
      {
        title: t('treatmentAndPlan', 'Tratamiento y plan'),
        fields: [
          { name: 'treatment', requiredText: t('writeTreatment', 'Escriba el tratamiento.') },
          { name: 'auxiliaryExams', isOptional: true },
          { name: 'workPlan', isOptional: true },
        ],
      },
    ],
  };
}
