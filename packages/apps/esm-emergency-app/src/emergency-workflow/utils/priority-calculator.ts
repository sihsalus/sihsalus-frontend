/**
 * Triage priority suggested to the professional in charge of triage, who confirms or changes it.
 *
 * Each vital sign is compared with:
 *
 *  1. The limits by age of the Peruvian emergency standard (NTS 042-MINSA/DGSP-V.01, RM 386-2006,
 *     Anexo 4), which uses these priorities:
 *       - I: gravedad súbita extrema
 *       - II: urgencia mayor
 *       - III: urgencia menor
 *       - IV: patología aguda común
 *  2. From 16 years of age, the National Early Warning Score 2 (Royal College of Physicians, 2017).
 *     It must not be used in younger patients: a healthy infant would be classified as critical.
 *  3. Before that age, the normal pulse and breathing by age (American Heart Association, PALS 2020).
 *
 * The most urgent result wins. What the standard leaves open is decided here and marked "Criterion".
 *
 * Sources:
 *  - https://www.gob.pe/institucion/minsa/normas-legales/251624-386-2006-minsa
 *  - https://www.rcp.ac.uk/improving-care/resources/national-early-warning-score-news-2/
 */

/** Peruvian emergency triage priority levels, from the most to the least urgent. */
export const triagePriorities = ['I', 'II', 'III', 'IV'] as const;
export type TriagePriority = (typeof triagePriorities)[number];

/** Level of consciousness on the ACVPU scale (Alert, Confusion, Voice, Pain, Unresponsive). */
export type Acvpu = 'A' | 'C' | 'V' | 'P' | 'U';

/** NEWS2 aggregate clinical-risk band. */
export type RiskBand = 'low' | 'low-medium' | 'medium' | 'high';

/** Vital signs used to suggest the triage priority. */
export interface TriageVitals {
  /** Breaths per minute. */
  respiratoryRate?: number;
  /** Peripheral oxygen saturation, percent (SpO2 — NEWS2 Scale 1). */
  oxygenSaturation?: number;
  /** Whether the patient is receiving supplemental oxygen (adds 2 to the NEWS2 score). */
  onSupplementalOxygen?: boolean;
  /** Systolic blood pressure, mmHg. */
  systolicBp?: number;
  /** Diastolic blood pressure, mmHg. */
  diastolicBp?: number;
  /** Heart rate / pulse, beats per minute. */
  heartRate?: number;
  /** Temperature, degrees Celsius. */
  temperature?: number;
  /** Level of consciousness on the ACVPU scale. Treated as alert when omitted. */
  consciousness?: Acvpu;
  /** Glasgow Coma Scale total (3–15). */
  glasgowComaScale?: number;
}

/** Why a priority is suggested. `age` is a young infant and `news2`, the added score of several signs. */
export type TriageFindingCode = Exclude<keyof TriageVitals, 'onSupplementalOxygen'> | 'age' | 'news2';

export interface TriageFinding {
  code: TriageFindingCode;
  priority: TriagePriority;
}

export interface TriagePriorityResult {
  priority: TriagePriority;
  /** The findings that led to that priority. */
  findings: Array<TriageFinding>;
  /** Aggregate NEWS2 score, or null for patients under 16 years of age. */
  news2Score: number | null;
}

interface Limits {
  /** Lower or equal is out of the limit. */
  atMost?: number;
  /** Lower is out of the limit. */
  below?: number;
  /** Higher or equal is out of the limit. */
  atLeast?: number;
  /** Higher is out of the limit. */
  above?: number;
}

type LimitedVital = 'respiratoryRate' | 'oxygenSaturation' | 'systolicBp' | 'diastolicBp' | 'heartRate';

const adultMonths = 12 * 12;
const news2Months = 16 * 12;
/** Criterion: the standard gives this limit for children only; at any age it means cyanosis. */
const criticalOxygenSaturation: Limits = { atMost: 85 };

/** Limits of Priority I (Anexo 4, "Signos vitales anormales"). */
function getCriticalLimits(ageInMonths: number): Partial<Record<LimitedVital, Limits>> {
  const oxygenSaturation = criticalOxygenSaturation;

  if (ageInMonths < 12) {
    return {
      heartRate: { atMost: 60, atLeast: 200 },
      systolicBp: { below: 60 },
      respiratoryRate: { atLeast: ageInMonths < 2 ? 60 : 50 },
      oxygenSaturation,
    };
  }
  if (ageInMonths < 5 * 12) {
    return {
      heartRate: { atMost: 60, atLeast: 180 },
      systolicBp: { below: 80 },
      respiratoryRate: { above: 40 },
      oxygenSaturation,
    };
  }
  if (ageInMonths < adultMonths) {
    // Criterion: the standard sets no limits from 5 to 11 years. The lowest normal systolic
    // pressure (PALS: 70 + 2 × age) links its values for preschoolers (80) and adults (90).
    const years = Math.floor(ageInMonths / 12);
    return {
      heartRate: { atMost: 60, above: 150 },
      systolicBp: { below: Math.min(70 + 2 * years, 90) },
      respiratoryRate: { below: 10, above: 35 },
      oxygenSaturation,
    };
  }
  return {
    heartRate: { below: 50, above: 150 },
    systolicBp: { below: 90, above: 220 },
    diastolicBp: { above: 110 },
    respiratoryRate: { below: 10, above: 35 },
    oxygenSaturation,
  };
}

/** Upper normal pulse and breathing of an awake child (PALS 2020). */
function getNormalMaximums(ageInMonths: number): { heartRate: number; respiratoryRate: number } {
  if (ageInMonths < 1) return { heartRate: 205, respiratoryRate: 60 };
  if (ageInMonths < 12) return { heartRate: 180, respiratoryRate: 53 };
  if (ageInMonths < 3 * 12) return { heartRate: 140, respiratoryRate: 37 };
  if (ageInMonths < 6 * 12) return { heartRate: 120, respiratoryRate: 28 };
  if (ageInMonths < adultMonths) return { heartRate: 118, respiratoryRate: 25 };
  return { heartRate: 100, respiratoryRate: 20 };
}

function isOutOfLimits(value: number | undefined, limits: Limits | undefined): boolean {
  if (value == null || !limits) return false;
  return (
    (limits.atMost != null && value <= limits.atMost) ||
    (limits.below != null && value < limits.below) ||
    (limits.atLeast != null && value >= limits.atLeast) ||
    (limits.above != null && value > limits.above)
  );
}

function getCriticalFindings(vitals: TriageVitals, ageInMonths: number): Array<TriageFindingCode> {
  const limits = getCriticalLimits(ageInMonths);
  const isPreschooler = ageInMonths >= 12 && ageInMonths < 5 * 12;
  const hasFever = vitals.temperature != null && vitals.temperature > 38;

  const findings: Array<TriageFindingCode> = (Object.keys(limits) as Array<LimitedVital>).filter(
    // "Frecuencia respiratoria > 40 x min (sin fiebre)": with fever it is still Priority II.
    (sign) => isOutOfLimits(vitals[sign], limits[sign]) && !(sign === 'respiratoryRate' && isPreschooler && hasFever),
  );
  if (vitals.glasgowComaScale != null && vitals.glasgowComaScale <= getCriticalGlasgow(ageInMonths)) {
    findings.push('glasgowComaScale');
  }
  if (vitals.consciousness === 'U') findings.push('consciousness');
  return findings;
}

/**
 * "Paciente inconsciente que no responde a estímulos" and, in children, any "trastorno de sensorio".
 * Criterion: under 2 years the verbal answers of the scale do not apply, so a point or two is not enough.
 */
function getCriticalGlasgow(ageInMonths: number): number {
  if (ageInMonths >= adultMonths) return 8;
  return ageInMonths < 2 * 12 ? 12 : 14;
}

function getUrgentFindings(vitals: TriageVitals, ageInMonths: number): Array<TriageFindingCode> {
  const { consciousness, glasgowComaScale, oxygenSaturation, respiratoryRate, temperature } = vitals;
  const findings: Array<TriageFindingCode> = [];

  // "Cualquier enfermedad en niños menores de 3 meses".
  if (ageInMonths < 3) findings.push('age');
  // "Niños menores de 2 años con T° ≥ 39 °C". Criterion: 35 °C or less at any age, as in NEWS2.
  if (temperature != null && ((ageInMonths < 2 * 12 && temperature >= 39) || temperature <= 35)) {
    findings.push('temperature');
  }
  // "Frecuencia respiratoria ≥ de 24 por minuto". Criterion: fast breathing by age (WHO) in children.
  const fastBreathing = ageInMonths < 5 * 12 ? 41 : ageInMonths < adultMonths ? 30 : 24;
  if (ageInMonths >= 12 && respiratoryRate != null && respiratoryRate >= fastBreathing) {
    findings.push('respiratoryRate');
  }
  // Criterion: the lowest band of NEWS2, at any age.
  if (oxygenSaturation != null && oxygenSaturation <= 91) findings.push('oxygenSaturation');
  // "Paciente con trastornos en el sensorio".
  if (glasgowComaScale != null && glasgowComaScale < 15) findings.push('glasgowComaScale');
  if (consciousness != null && consciousness !== 'A') findings.push('consciousness');
  return findings;
}

/** NEWS2 sub-score for respiratory rate (breaths/min). */
export function scoreRespiratoryRate(rate: number): number {
  if (rate <= 8) return 3;
  if (rate <= 11) return 1;
  if (rate <= 20) return 0;
  if (rate <= 24) return 2;
  return 3;
}

/** NEWS2 sub-score for oxygen saturation (SpO2 Scale 1, %). */
export function scoreOxygenSaturation(spo2: number): number {
  if (spo2 <= 91) return 3;
  if (spo2 <= 93) return 2;
  if (spo2 <= 95) return 1;
  return 0;
}

/** NEWS2 sub-score for systolic blood pressure (mmHg). */
export function scoreSystolicBp(systolic: number): number {
  if (systolic <= 90) return 3;
  if (systolic <= 100) return 2;
  if (systolic <= 110) return 1;
  if (systolic <= 219) return 0;
  return 3;
}

/** NEWS2 sub-score for heart rate / pulse (beats/min). */
export function scoreHeartRate(rate: number): number {
  if (rate <= 40) return 3;
  if (rate <= 50) return 1;
  if (rate <= 90) return 0;
  if (rate <= 110) return 1;
  if (rate <= 130) return 2;
  return 3;
}

/** NEWS2 sub-score for temperature (°C). */
export function scoreTemperature(celsius: number): number {
  if (celsius <= 35.0) return 3;
  if (celsius <= 36.0) return 1;
  if (celsius <= 38.0) return 0;
  if (celsius <= 39.0) return 1;
  return 2;
}

/** NEWS2 sub-score for the ACVPU level of consciousness. Anything other than alert scores 3. */
export function scoreConsciousness(acvpu: Acvpu): number {
  return acvpu === 'A' ? 0 : 3;
}

/** Maps a NEWS2 aggregate score (and single-parameter red flag) to its clinical-risk band. */
export function toRiskBand(news2Score: number, hasRedFlag: boolean): RiskBand {
  if (news2Score >= 7) return 'high';
  if (news2Score >= 5) return 'medium';
  if (hasRedFlag) return 'low-medium';
  return 'low';
}

function getNews2Findings(vitals: TriageVitals): { score: number; findings: Array<TriageFinding> } {
  const subScores: Partial<Record<TriageFindingCode, number>> = {};
  if (vitals.respiratoryRate != null) subScores.respiratoryRate = scoreRespiratoryRate(vitals.respiratoryRate);
  if (vitals.oxygenSaturation != null) subScores.oxygenSaturation = scoreOxygenSaturation(vitals.oxygenSaturation);
  if (vitals.systolicBp != null) subScores.systolicBp = scoreSystolicBp(vitals.systolicBp);
  if (vitals.heartRate != null) subScores.heartRate = scoreHeartRate(vitals.heartRate);
  if (vitals.temperature != null) subScores.temperature = scoreTemperature(vitals.temperature);
  if (vitals.consciousness != null) subScores.consciousness = scoreConsciousness(vitals.consciousness);

  const signs = Object.entries(subScores) as Array<[TriageFindingCode, number]>;
  const redFlags = signs.filter(([, points]) => points === 3);
  const score = signs.reduce((total, [, points]) => total + points, vitals.onSupplementalOxygen ? 2 : 0);

  switch (toRiskBand(score, redFlags.length > 0)) {
    case 'high':
      return { score, findings: [{ code: 'news2', priority: 'I' }] };
    case 'medium':
      return { score, findings: [{ code: 'news2', priority: 'II' }] };
    case 'low-medium':
      return { score, findings: redFlags.map(([code]) => ({ code, priority: 'II' as const })) };
    default:
      return {
        score,
        findings: signs.filter(([, points]) => points > 0).map(([code]) => ({ code, priority: 'III' as const })),
      };
  }
}

/** Without an age (nobody could tell it), the patient is assessed as an adult. */
export function calculateTriagePriority(vitals: TriageVitals, ageInMonths = news2Months): TriagePriorityResult {
  const findings: Array<TriageFinding> = [
    ...getCriticalFindings(vitals, ageInMonths).map((code) => ({ code, priority: 'I' as const })),
    ...getUrgentFindings(vitals, ageInMonths).map((code) => ({ code, priority: 'II' as const })),
  ];

  // "Fiebre > de 39° sin síntomas asociados".
  if (vitals.temperature != null && vitals.temperature > 39) findings.push({ code: 'temperature', priority: 'III' });

  let news2Score: number | null = null;
  if (ageInMonths >= news2Months) {
    const news2 = getNews2Findings(vitals);
    news2Score = news2.score;
    findings.push(...news2.findings);
  } else {
    const normal = getNormalMaximums(ageInMonths);
    for (const code of ['heartRate', 'respiratoryRate'] as const) {
      const value = vitals[code];
      if (value != null && value > normal[code]) findings.push({ code, priority: 'III' });
    }
  }

  const priority = getMostUrgent(findings.map((finding) => finding.priority)) ?? 'IV';
  return {
    priority,
    findings: findings.filter(
      (finding, index) =>
        finding.priority === priority &&
        findings.findIndex(({ code, priority: other }) => code === finding.code && other === priority) === index,
    ),
    news2Score,
  };
}

/** The most urgent of several priorities, or null when there is none. */
export function getMostUrgent(priorities: Array<TriagePriority | null>): TriagePriority | null {
  return triagePriorities.find((priority) => priorities.includes(priority)) ?? null;
}

export function isLessUrgent(priority: TriagePriority | null, reference: TriagePriority | null): boolean {
  return (
    priority != null && reference != null && triagePriorities.indexOf(priority) > triagePriorities.indexOf(reference)
  );
}
