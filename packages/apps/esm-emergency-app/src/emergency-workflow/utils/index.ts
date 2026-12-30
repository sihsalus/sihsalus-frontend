/**
 * Emergency Workflow Utilities
 *
 * Utility functions for the emergency workflow:
 * - Priority suggested by the vital signs, according to the Peruvian standard
 * - Triage completeness validation
 */

export {
  type Acvpu,
  calculateTriagePriority,
  getMostUrgent,
  isLessUrgent,
  type RiskBand,
  scoreConsciousness,
  scoreHeartRate,
  scoreOxygenSaturation,
  scoreRespiratoryRate,
  scoreSystolicBp,
  scoreTemperature,
  type TriageFinding,
  type TriageFindingCode,
  type TriagePriority,
  type TriagePriorityResult,
  type TriageVitals,
  toRiskBand,
  triagePriorities,
} from './priority-calculator';
export {
  REQUIRED_TRIAGE_VITALS,
  type RequiredTriageVital,
  type TriageValidationResult,
  validateTriageComplete,
} from './triage-validator';
