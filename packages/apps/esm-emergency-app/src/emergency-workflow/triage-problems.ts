/**
 * Reasons for coming to the emergency service, each with the priority set by the Peruvian standard
 * (NTS 042-MINSA/DGSP-V.01, Anexo 4 "Lista de daños según prioridad de atención"), in the text that
 * RM 625-2026/MINSA replaced in July 2026.
 *
 * The names are data, written as in the standard or shortened. When it lists the same problem under
 * two priorities, the more urgent one is kept. Each hospital can change the list in `triageProblems`.
 *
 * Sources:
 *  - https://www.gob.pe/institucion/minsa/normas-legales/8389687-625-2026-minsa
 *  - https://www.gob.pe/institucion/minsa/normas-legales/251624-386-2006-minsa
 */
import { toSearchable } from '../utils/search';
import { getMostUrgent, type TriagePriority } from './utils/priority-calculator';

export const triageProblemGroups = ['all', 'adults', 'children', 'women'] as const;
/** Who a problem applies to: everybody, adults, people under 18 years of age, or women. */
export type TriageProblemGroup = (typeof triageProblemGroups)[number];

export interface TriageProblem {
  name: string;
  priority: TriagePriority;
  group?: TriageProblemGroup;
}

const adultMonths = 18 * 12;
/** From this age, the problems of women are offered. */
const womenMonths = 10 * 12;

function toProblems(
  priority: TriagePriority,
  names: Partial<Record<TriageProblemGroup, Array<string>>>,
): Array<TriageProblem> {
  return triageProblemGroups.flatMap((group) => (names[group] ?? []).map((name) => ({ name, priority, group })));
}

/** The problems of the current Anexo 4. */
const listedProblems: Array<TriageProblem> = [
  ...toProblems('I', {
    all: [
      'Paro cardiorrespiratorio',
      'Coma o inconsciencia',
      'Compromiso de conciencia severo (Glasgow menor de 9)',
      'Dolor torácico con inestabilidad hemodinámica',
      'Bradicardia o taquicardia con inestabilidad hemodinámica',
      'Arritmia con compromiso hemodinámico',
      // The standard lists it for children. In adults it is what defines this priority.
      'Shock de cualquier tipo',
      'Insuficiencia respiratoria severa',
      'Cianosis',
      'Obstrucción de la vía aérea',
      'Crisis asmática severa',
      'Reacción alérgica severa con dificultad respiratoria o inestabilidad hemodinámica',
      'Convulsiones activas o consecutivas',
      'Hemorragia masiva o incontrolable',
      'Politraumatismo con inestabilidad hemodinámica o compromiso neurovascular',
      'Amputación aguda, parcial o completa',
      'Síndrome compartimental',
      'Traumatismo encefalocraneano severo',
      'Herida por arma de fuego o arma blanca con inestabilidad hemodinámica',
      'Herida por arma de fuego o arma blanca en cabeza, cuello, tórax o abdomen',
      'Gran quemado o quemadura de la vía aérea',
      'Intoxicación o sobredosis con compromiso de conciencia',
      'Ingesta de cáusticos',
      'Glicemia menor de 70 mg/dl con alteración neurológica',
    ],
    children: [
      'Apnea confirmada por personal de salud',
      'Insuficiencia respiratoria con saturación menor de 90 %',
      'Laringitis obstructiva grado 3 o 4',
      'Deshidratación severa',
      'Diabetes con compromiso de conciencia',
      'Caída de altura con síntomas neurológicos',
      'Caída de altura en lactante',
      'Accidente por inmersión (mar, piscina o río)',
      'Electrocución',
      'Quemadura con riesgo vital o en cara, genitales u otra zona especial',
      'Intento suicida con compromiso de conciencia',
    ],
    // The standard says "en gestación < a 20 semanas", but active seizures are Priority I in anybody.
    women: ['Convulsiones en gestante'],
  }),
  ...toProblems('II', {
    all: [
      'Dolor precordial o ardor precordial intenso, con estabilidad hemodinámica',
      'Síncope reciente',
      'Estado posconvulsivo',
      'Compromiso de conciencia (Glasgow 9 a 12)',
      'Focalización neurológica aguda (hemiparesia o alteración visual)',
      'Pérdida aguda de la visión, parcial o completa',
      'Trauma ocular agudo',
      'Hemorragia activa con compromiso hemodinámico',
      'Emergencia hipertensiva',
      'Herida por arma de fuego o arma blanca sin inestabilidad hemodinámica',
      'Caída de altura con inestabilidad hemodinámica o sospecha de fractura',
      'Fractura expuesta o de hueso largo con deformación evidente',
      'Diabetes descompensada con sospecha de cetoacidosis o estado hiperosmolar',
      'Glicemia menor de 70 mg/dl sin compromiso de conciencia',
      'Crisis asmática moderada',
      'Reacción alérgica severa',
      'Fiebre en paciente inmunodeprimido',
      'Fiebre mayor de 38,5 °C con petequias',
      'Intoxicación sin compromiso de conciencia ni hemodinámico',
      'Dolor severo (8 a 10)',
      'Dolor testicular agudo',
      'Agitación psicomotora',
      'Ideación suicida activa',
    ],
    adults: [
      'Hipotensión con señales de hipoperfusión',
      'Politraumatismo con estabilidad hemodinámica',
      'Quemadura reciente en cara, cuello o genitales, o en más del 10 % del cuerpo',
    ],
    children: [
      'Dificultad respiratoria (tiraje, polipnea o aleteo nasal)',
      'Enfermedad respiratoria aguda con saturación menor de 94 %',
      'Laringitis obstructiva grado 2',
      'Bronquitis obstructiva moderada',
      'Apnea recuperada',
      'Pérdida de conciencia recuperada',
      'Recién nacido con fiebre (menos de 6 semanas)',
      'Taquicardia sin fiebre',
      'Paresia aguda de una extremidad',
      'Traumatismo encefalocraneano en evolución',
      'Diarrea o vómitos con deshidratación',
      'Varicela sobreinfectada',
      'Fiebre en paciente oncológico',
      'Golpe en paciente hemofílico',
      'Sangrado activo',
      'Quemadura sin riesgo vital',
      'Trauma bucal con sangrado o avulsión de diente permanente',
      'Dolor vulvovaginal agudo',
      'Lesiones agudas por agresión sexual',
      'Ingesta reciente de cuerpo extraño sin compromiso respiratorio',
      'Dolor articular con impotencia funcional',
      'Psicosis con intento suicida',
    ],
  }),
  ...toProblems('III', {
    all: [
      'Retención urinaria aguda',
      'Trauma abdominal cerrado sin compromiso hemodinámico',
      'Caída de altura sin inestabilidad hemodinámica',
      'Sospecha de fractura o esguince',
      'Herida que requiere sutura',
      'Infección de piel o partes blandas con dolor, edema y compromiso articular',
      'Glucometría mayor de 250 mg/dl con síntomas',
      'Cólico biliar o renal que no responde a analgésicos',
      'Convulsión en las últimas 24 horas, ya consciente',
      'Hipotermia sin compromiso de conciencia',
      'Presión arterial elevada sin síntomas',
      'Dolor abdominal focalizado con sospecha de abdomen agudo',
      'Dolor moderado agudo (5 a 7)',
      'Dolor torácico de tipo muscular, sin características anginosas',
      'Palpitaciones sin signos de alarma',
      'Vértigo o mareo agudo sin alteración neurológica',
      'Segunda consulta por una enfermedad aguda',
    ],
    adults: [
      'Trauma craneano con Glasgow de 13 a 15',
      'Disnea sin criterios de insuficiencia respiratoria',
      'Quemadura eléctrica o química simple',
      'Ingesta de medicamentos sin ideación suicida',
      'Taquicardia sin compromiso hemodinámico tras cirugía bariátrica reciente',
      'Lesiones agudas por agresión sexual',
    ],
    children: [
      // The standard adds "con saturación menor a 90 %", which it also lists under Priority I.
      'Enfermedad respiratoria estable con riesgo de agravarse',
      'Síndrome bronquial obstructivo o crisis de asma leve',
      'Bronconeumonía ya diagnosticada, sin dificultad respiratoria',
      'Infección de piel con celulitis, sin inestabilidad hemodinámica',
      'Traumatismo craneal con vómitos, en alerta',
      'Politraumatismo sin riesgo vital',
      'Sangrado genital agudo',
      'Sangrado gastrointestinal con signos vitales normales',
      'Fiebre mayor de 39 °C en preescolar o escolar',
      'Fiebre en lactante menor de 6 meses',
      'Infección urinaria en tratamiento que persiste con fiebre',
      'Vómitos o diarrea sin deshidratación en menor de 2 años',
    ],
  }),
  ...toProblems('IV', {
    all: [
      'Dolor de oído leve',
      'Dolor abdominal leve con náuseas o diarrea y signos vitales estables',
      'Herida que no requiere sutura',
      'Intoxicación alimentaria',
      'Trastorno de músculos o ligamentos',
      'Otitis media aguda',
      'Deshidratación hidroelectrolítica leve',
      'Osteocondropatía aguda',
      'Sinusitis aguda',
      'Urticaria',
      'Lumbalgia aguda',
      'Hipertensión arterial leve no controlada',
      'Síndrome vertiginoso',
      'Funcionamiento defectuoso de colostomía, ureterostomía o talla vesical',
      'Signos o síntomas leves de depresión o angustia',
      'Infección urinaria alta',
    ],
    // In children, "crisis de asma leve" is Priority III.
    adults: ['Broncoespasmo leve'],
    women: [
      'Sangrado vaginal leve en no gestante, con funciones vitales estables',
      'Hiperémesis gravídica sin compromiso metabólico',
    ],
  }),
  ...toProblems('V', {
    all: [
      'Faringitis aguda',
      'Amigdalitis aguda',
      'Enfermedad diarreica aguda sin deshidratación ni vómitos',
      'Absceso sin fiebre',
      'Fiebre sin síntomas asociados',
      'Resfrío común',
      'Dolor de garganta sin disfagia',
      'Enfermedad crónica no descompensada',
    ],
  }),
];

/**
 * The current Anexo 4 only has "las patologías más frecuentes", and almost nothing about pregnancy.
 * Criterion: what it does not mention keeps the priority that it had in the Anexo 4 of 2006.
 */
const previousProblems: Array<TriageProblem> = [
  ...toProblems('I', {
    all: [
      'Mordedura de serpiente u otro animal ponzoñoso',
      'Intoxicación por organofosforados',
      'Abdomen agudo con descompensación hemodinámica',
      'Evisceración',
      'Sospecha de traumatismo vertebromedular',
    ],
    adults: ['Intento suicida'],
    children: ['Hipertermia maligna'],
    women: ['Embarazo ectópico roto'],
  }),
  ...toProblems('II', {
    all: [
      'Hemoptisis',
      'Síndrome meníngeo',
      'Cefalea de más de 12 horas',
      'Hipotonía o flacidez muscular aguda y progresiva',
      'Enfermedad vascular aguda',
      'Flebitis o tromboflebitis',
      'Descompensación hepática',
      'Descompensación tiroidea',
      'Hernia umbilical o inguinal incarcerada',
      'Síntomas y signos de cólera',
      'Hematuria macroscópica',
      'Coagulopatía sin descompensación hemodinámica',
      'Síntomas agudos en posoperado de cirugía altamente especializada o en hemodiálisis',
      'Síndrome de abstinencia de drogas o alcohol',
      'Crisis de ansiedad',
      'Reagudización de cuadro psicótico sin conducta suicida ni agitación',
      'Demencia con conducta psicótica',
      'Cuerpo extraño en orificios corporales',
      'Herpes zóster ocular',
      'Enfermedad eruptiva aguda complicada',
    ],
    adults: [
      'Cuerpo extraño en esófago o estómago',
      'Deshidratación aguda sin descompensación hemodinámica',
      'Sangrado gastrointestinal con signos vitales estables',
    ],
    children: ['Agresión física', 'Cefalea o epistaxis no controlada'],
    women: [
      'Hemorragia en el embarazo',
      'Aborto provocado no terapéutico o intento fallido de aborto',
      'Amenaza de parto prematuro',
      'Ausencia de movimientos fetales (2.° y 3.er trimestre)',
      'Sangrado posparto',
      'Hipertensión que complica el embarazo',
      'Signos y síntomas de toxemia severa',
      'Bradicardia fetal (menos de 120) o taquicardia fetal (más de 160)',
      'Traumatismo abdominal en gestante',
      'Deshidratación por hiperémesis',
      'Cefalea en gestante',
      'Epigastralgia en gestante',
      'Edema generalizado en gestante',
      'Enfermedad inflamatoria pélvica',
    ],
  }),
];

export const triageProblems: Array<TriageProblem> = [...listedProblems, ...previousProblems];

/** The problems to offer for a patient. Those of a group are also offered when its age or sex is unknown. */
export function getProblemsForPatient(
  problems: Array<TriageProblem>,
  { ageInMonths, gender }: { ageInMonths: number | null; gender?: string },
): Array<TriageProblem> {
  return problems.filter(({ group }) => {
    switch (group) {
      case 'adults':
        return ageInMonths == null || ageInMonths >= adultMonths;
      case 'children':
        return ageInMonths == null || ageInMonths < adultMonths;
      case 'women':
        return gender !== 'M' && (ageInMonths == null || ageInMonths >= womenMonths);
      default:
        return true;
    }
  });
}

/** The priority that the list gives to a reason, or null when it is not in the list. */
export function getProblemPriority(problems: Array<TriageProblem>, reason: string): TriagePriority | null {
  const name = toSearchable(reason.trim());
  return getMostUrgent(
    problems.filter((problem) => toSearchable(problem.name) === name).map(({ priority }) => priority),
  );
}
