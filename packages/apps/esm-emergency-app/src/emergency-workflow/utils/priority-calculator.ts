/**
 * Triage priority suggested to the professional in charge of triage, who confirms or changes it.
 *
 * Each vital sign is compared with:
 *
 *  1. The Peruvian emergency standard (NTS 042-MINSA/DGSP-V.01), with the definitions and the Anexo 4
 *     that RM 625-2026/MINSA replaced in July 2026. It uses these priorities:
 *       - I: gravedad súbita extrema
 *       - II: emergencia
 *       - III: urgencia
 *       - IV: urgencia menor
 *       - V: no urgencia
 *     The Anexo 4 of 2006 had limits of pulse, pressure and breathing by age. The current one only has
 *     numbers for the Glasgow scale, the oxygen saturation and the fever, and describes the rest.
 *  2. From 16 years of age, the National Early Warning Score 2 (Royal College of Physicians, 2017).
 *     It must not be used in younger patients: a healthy infant would be classified as critical.
 *  3. Before that age, the normal pulse and breathing by age (American Heart Association, PALS 2020)
 *     and the fast breathing of the World Health Organization.
 *
 * The most urgent result wins. What the standard leaves open is decided here and marked "Criterion".
 *
 * Sources:
 *  - https://www.gob.pe/institucion/minsa/normas-legales/8389687-625-2026-minsa
 *  - https://www.gob.pe/institucion/minsa/normas-legales/251624-386-2006-minsa
 *  - https://www.rcp.ac.uk/improving-care/resources/national-early-warning-score-news-2/
 */

/** Peruvian emergency triage priority levels, from the most to the least urgent. */
export const triagePriorities = ['I', 'II', 'III', 'IV', 'V'] as const;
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

/** Why a priority is suggested. `news2` is the added score of several signs. */
export type TriageFindingCode = Exclude<keyof TriageVitals, 'onSupplementalOxygen'> | 'news2';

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

const adolescentMonths = 12 * 12;
const news2Months = 16 * 12;
const adultMonths = 18 * 12;

/**
 * The lowest systolic pressure that is not hypotension. Criterion: the values that the Anexo 4 had in
 * 2006 and, from 5 to 11 years, the lowest normal pressure of PALS (70 + 2 × age), which links them.
 */
function getLowestSystolicBp(ageInMonths: number): number {
  if (ageInMonths < 12) return 60;
  if (ageInMonths < 5 * 12) return 80;
  return Math.min(70 + 2 * Math.floor(ageInMonths / 12), 90);
}

/** Upper normal pulse and breathing of an awake child (PALS 2020). */
function getNormalMaximums(ageInMonths: number): { heartRate: number; respiratoryRate: number } {
  if (ageInMonths < 1) return { heartRate: 205, respiratoryRate: 60 };
  if (ageInMonths < 12) return { heartRate: 180, respiratoryRate: 53 };
  if (ageInMonths < 3 * 12) return { heartRate: 140, respiratoryRate: 37 };
  if (ageInMonths < 6 * 12) return { heartRate: 120, respiratoryRate: 28 };
  if (ageInMonths < adolescentMonths) return { heartRate: 118, respiratoryRate: 25 };
  return { heartRate: 100, respiratoryRate: 20 };
}

/** Fast breathing of a child ("polipnea"), from this many breaths per minute (WHO). */
function getFastBreathing(ageInMonths: number): number {
  if (ageInMonths < 2) return 60;
  if (ageInMonths < 12) return 50;
  return ageInMonths < 5 * 12 ? 40 : 30;
}

/** Priority I. */
function getCriticalFindings(vitals: TriageVitals, ageInMonths: number): Array<TriageFindingCode> {
  const { consciousness, glasgowComaScale, heartRate, oxygenSaturation, respiratoryRate, systolicBp } = vitals;
  const findings: Array<TriageFindingCode> = [];

  // "Compromiso de conciencia severo, Glasgow < 9" and "paciente en coma o inconsciente".
  if (glasgowComaScale != null && glasgowComaScale < 9) findings.push('glasgowComaScale');
  if (consciousness === 'U') findings.push('consciousness');

  // "Insuficiencia respiratoria con […] saturación < 90 %", in children. Criterion: the standard asks for
  // cyanosis in adults, which is seen at about 85 %.
  if (oxygenSaturation != null && (ageInMonths < adultMonths ? oxygenSaturation < 90 : oxygenSaturation <= 85)) {
    findings.push('oxygenSaturation');
  }
  // "Respiración ineficaz". Criterion: the values that the Anexo 4 had in 2006.
  if (respiratoryRate != null && (respiratoryRate < 10 || (ageInMonths >= adolescentMonths && respiratoryRate > 35))) {
    findings.push('respiratoryRate');
  }

  const isHypotensive = systolicBp != null && systolicBp < getLowestSystolicBp(ageInMonths);
  if (ageInMonths < news2Months) {
    // "Pacientes en shock de cualquier tipo": in children the pressure is the last sign to fall.
    if (isHypotensive) findings.push('systolicBp');
    // Criterion: PALS starts compressions at this pulse if the perfusion is poor.
    if (heartRate != null && heartRate <= (ageInMonths < adolescentMonths ? 60 : 49)) findings.push('heartRate');
  } else if (isHypotensive && heartRate != null && (heartRate < 50 || heartRate > 100)) {
    // "Bradicardia o taquicardia con signos de inestabilidad hemodinámica". An adult with hypotension
    // alone is Priority II, "hipotensión con señales de hipoperfusión".
    findings.push('systolicBp', 'heartRate');
  }
  return findings;
}

/** Priority II. */
function getEmergencyFindings(vitals: TriageVitals, ageInMonths: number): Array<TriageFindingCode> {
  const { consciousness, glasgowComaScale, heartRate, oxygenSaturation, respiratoryRate, temperature } = vitals;
  const findings: Array<TriageFindingCode> = [];

  // "Compromiso de conciencia, Glasgow 9-12". Criterion: also 13 and 14, as in NEWS2; the standard only
  // speaks of them after a head trauma (Priority III).
  if (glasgowComaScale != null && glasgowComaScale < 15) findings.push('glasgowComaScale');
  if (consciousness != null && consciousness !== 'A') findings.push('consciousness');

  // "Patología respiratoria aguda con oximetría < 94 %", in children. Criterion: in adults, 91 % (NEWS2).
  if (oxygenSaturation != null && oxygenSaturation < (ageInMonths < adultMonths ? 94 : 92)) {
    findings.push('oxygenSaturation');
  }
  // "Recién nacido febril (< 6 semanas de vida)". Criterion: before 2 months, and also a temperature
  // under 35.5 °C, because both are danger signs at that age (WHO).
  if (ageInMonths < 2 && temperature != null && (temperature >= 38 || temperature < 35.5)) {
    findings.push('temperature');
  }
  if (ageInMonths < news2Months) {
    // "Signos evidentes de dificultad respiratoria: […] polipnea".
    if (respiratoryRate != null && respiratoryRate >= getFastBreathing(ageInMonths)) findings.push('respiratoryRate');
    // "Taquicardia en paciente no febril". Criterion: with fever, or if it was not measured, from the pulse
    // that suggests an arrhythmia (PALS).
    const hasNoFever = temperature != null && temperature < 38;
    const tachycardia = hasNoFever ? getNormalMaximums(ageInMonths).heartRate + 1 : ageInMonths < 12 ? 220 : 180;
    if (heartRate != null && heartRate >= tachycardia) findings.push('heartRate');
  }
  return findings;
}

/** Priority III and, for a slightly high pressure, Priority IV. */
function getLesserFindings(vitals: TriageVitals, ageInMonths: number): Array<TriageFinding> {
  const { diastolicBp, systolicBp, temperature } = vitals;
  const findings: Array<TriageFinding> = [];

  // "Fiebre del lactante < 6 meses", "fiebre del preescolar y escolar > 39 °C" (Criterion: at any age)
  // and "hipotermia sin compromiso de conciencia".
  if (temperature != null && (temperature > 39 || temperature <= 35 || (ageInMonths < 6 && temperature >= 38))) {
    findings.push({ code: 'temperature', priority: 'III' });
  }
  if (ageInMonths >= adolescentMonths) {
    // "Cifras de presión arterial elevadas sin sintomatología asociada" is III and "hipertensión arterial
    // leve no controlada", IV. Criterion: mild is grade 1 (International Society of Hypertension, 2020).
    const pressures = [
      ['systolicBp', systolicBp, 140, 160],
      ['diastolicBp', diastolicBp, 90, 100],
    ] as const;
    for (const [code, value, mild, high] of pressures) {
      if (value != null && value >= mild) findings.push({ code, priority: value >= high ? 'III' : 'IV' });
    }
  }
  if (ageInMonths < news2Months) {
    const normal = getNormalMaximums(ageInMonths);
    for (const code of ['heartRate', 'respiratoryRate'] as const) {
      const value = vitals[code];
      if (value != null && value > normal[code]) findings.push({ code, priority: 'III' });
    }
  }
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
      return {
        score,
        // "Hipotermia sin compromiso de conciencia" is Priority III.
        findings: redFlags.map(([code]): TriageFinding => ({ code, priority: code === 'temperature' ? 'III' : 'II' })),
      };
    default: {
      const altered = signs.filter(([, points]) => points > 0);
      // "Fiebre sin síntomas asociados" is Priority V. Above 39 °C it has its own rule.
      const isOnlyFever = altered.every(([code]) => code === 'temperature') && (vitals.temperature ?? 0) > 38;
      // Criterion: two points in a sign, or three in all, are Priority III. Less than that, IV.
      const priority = score >= 3 || altered.some(([, points]) => points === 2) ? 'III' : 'IV';
      return { score, findings: isOnlyFever ? [] : altered.map(([code]): TriageFinding => ({ code, priority })) };
    }
  }
}

/** Without an age (nobody could tell it), the patient is assessed as an adult. */
export function calculateTriagePriority(vitals: TriageVitals, ageInMonths = adultMonths): TriagePriorityResult {
  const findings: Array<TriageFinding> = [
    ...getCriticalFindings(vitals, ageInMonths).map((code) => ({ code, priority: 'I' as const })),
    ...getEmergencyFindings(vitals, ageInMonths).map((code) => ({ code, priority: 'II' as const })),
    ...getLesserFindings(vitals, ageInMonths),
  ];

  let news2Score: number | null = null;
  if (ageInMonths >= news2Months) {
    const news2 = getNews2Findings(vitals);
    news2Score = news2.score;
    findings.push(...news2.findings);
  }

  const priority = getMostUrgent(findings.map((finding) => finding.priority)) ?? 'V';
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
