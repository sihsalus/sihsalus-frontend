/**
 * Reasons for coming to the emergency service, each with the priority set by the Peruvian standard
 * (NT 042-MINSA/DGSP-V.01, RM 386-2006, Anexo 4 "Lista de daños según prioridad de atención").
 *
 * The names are data, written as in the standard or shortened. When it lists the same problem under
 * two priorities, the more urgent one is kept. Each hospital can change the list in `triageProblems`.
 *
 * Source: https://www.gob.pe/institucion/minsa/normas-legales/251624-386-2006-minsa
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

export const triageProblems: Array<TriageProblem> = [
  ...toProblems('I', {
    all: [
      'Paro cardiorrespiratorio',
      'Dolor torácico precordial de posible origen cardiogénico',
      'Dificultad respiratoria (polipnea, taquipnea, tiraje, sibilantes, estridor o cianosis)',
      'Shock (hemorrágico, cardiogénico, distributivo u obstructivo)',
      'Arritmia con compromiso hemodinámico',
      'Hemorragia profusa',
      'Obstrucción de vía respiratoria alta',
      'Inestabilidad hemodinámica (hipotensión, shock o crisis hipertensiva)',
      'Paciente inconsciente que no responde a estímulos',
      'Trauma severo o politraumatismo',
      'Víctima de accidente de tránsito',
      'Quemaduras en más del 20 % de la superficie corporal',
      'Caída o precipitación de altura',
      'Dos o más fracturas de huesos largos proximales',
      'Lesión en extremidades con compromiso neurovascular',
      'Herida de bala o arma blanca',
      'Sospecha de traumatismo vertebromedular',
      'Evisceración',
      'Amputación con sangrado no controlado',
      'Traumatismo encefalocraneano',
      'Status convulsivo',
      'Sobredosis de drogas o alcohol con depresión respiratoria',
      'Ingesta de organofosforados, ácidos o álcalis',
      'Intoxicación o envenenamiento',
      // The standard says "otras intoxicaciones o envenenamientos".
      'Mordedura de serpiente u otro animal ponzoñoso',
      'Abdomen agudo con descompensación hemodinámica',
      'Intento suicida',
      'Agitación psicomotora con conducta heteroagresiva',
    ],
    children: [
      'Períodos de apnea',
      'Cambios en el estado mental (letargia, delirio, alucinaciones o llanto débil)',
      'Trastornos del sensorio',
      'Deshidratación con shock (llenado capilar mayor de 3 segundos)',
      'Sangrado: hematemesis, rectal, vaginal o epistaxis severa',
      'Quemaduras en cara o en más del 10 % de área corporal',
      'Quemaduras por fuego en ambiente cerrado',
      'Aspiración u obstrucción con cuerpo extraño',
      'Status asmático',
      'Hipertermia maligna',
    ],
    women: ['Embarazo ectópico roto'],
  }),
  ...toProblems('II', {
    all: [
      'Crisis asmática con broncoespasmo moderado',
      'Diabetes mellitus descompensada',
      'Hemoptisis',
      'Abdomen agudo',
      'Convulsión reciente en paciente consciente',
      'Dolor torácico no cardiogénico sin compromiso hemodinámico',
      'Arritmia sin compromiso hemodinámico',
      'Hipotonía o flacidez muscular aguda y progresiva',
      'Descompensación hepática',
      'Hernia umbilical o inguinal incarcerada',
      'Descompensación tiroidea',
      'Contusión o traumatismo con sospecha de fractura o luxación',
      'Contusión o traumatismo leve sin signos de fractura o luxación',
      'Esguince',
      'Herida cortante que requiere sutura',
      'Lesión ocular: perforación, laceración o avulsión',
      'Desprendimiento de retina',
      'Fiebre y signos inflamatorios en articulaciones',
      'Síntomas y signos de cólera',
      'Deshidratación aguda sin descompensación hemodinámica',
      'Hematuria macroscópica',
      'Reacción alérgica sin compromiso respiratorio',
      'Fiebre o infección en paciente inmunosuprimido',
      'Síntomas agudos en posoperado de cirugía altamente especializada o en hemodiálisis',
      'Coagulopatía sin descompensación hemodinámica',
      'Sobredosis de drogas o alcohol sin depresión respiratoria',
      'Síndrome de abstinencia de drogas o alcohol',
      'Cefalea con antecedente de trauma craneal',
      'Cefalea de más de 12 horas',
      'Síndrome meníngeo',
      'Enfermedad vascular aguda',
      'Cólico renal de más de 6 horas sin respuesta a la analgesia',
      'Retención urinaria',
      'Cuerpo extraño en orificios corporales',
      'Cuerpo extraño en esófago o estómago',
      'Ideación suicida',
      'Crisis de ansiedad',
      'Reagudización de cuadro psicótico sin conducta suicida ni agitación',
      'Demencia con conducta psicótica',
      'Enfermedad inflamatoria pélvica',
      'Flebitis o tromboflebitis',
      'Herpes zóster ocular',
      'Enfermedad eruptiva aguda complicada',
    ],
    adults: ['Sangrado gastrointestinal con signos vitales estables', 'Trastornos del sensorio'],
    children: [
      'Dolor abdominal',
      'Trauma craneano sin cambios en el estado mental ni fracturas obvias',
      'Fiebre con petequias o púrpura',
      'Síntomas de infección urinaria',
      'Convulsión reciente, síncope o mareos',
      'Cefalea o epistaxis no controlada',
      'Quemaduras en menos del 10 % de área corporal',
      'Trauma ocular no penetrante',
      'Laceración con sangrado activo que requiere sutura',
      'Agresión física',
      'Odontalgia',
      'Otalgia',
    ],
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
    ],
  }),
  ...toProblems('III', {
    all: [
      'Herida que no requiere sutura',
      'Intoxicación alimentaria',
      'Trastorno de músculos o ligamentos',
      'Otitis media aguda',
      'Deshidratación hidroelectrolítica leve',
      'Osteocondropatía aguda',
      'Sinusitis aguda',
      'Urticaria',
      'Fiebre de más de 39 °C sin síntomas asociados',
      'Síndrome vertiginoso y trastorno vascular',
      'Celulitis o absceso con fiebre',
      'Funcionamiento defectuoso de colostomía, ureterostomía o talla vesical',
      'Lumbalgia aguda',
      'Broncoespasmo leve',
      'Hipertensión arterial leve no controlada',
      'Signos y síntomas de depresión',
      'Crisis disociativa',
      'Neurosis de ansiedad',
      'Paciente psicótico con reagudización de síntomas, sin conducta psicótica',
    ],
    adults: [
      'Dolor abdominal leve con náuseas, vómitos o diarrea y signos vitales estables',
      'Infección urinaria alta',
    ],
    women: ['Hiperémesis gravídica sin compromiso metabólico'],
  }),
  ...toProblems('IV', {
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
    adults: ['Dolor de oído leve'],
    women: ['Sangrado vaginal leve en no gestante, con funciones vitales estables'],
  }),
];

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
