import {
  calculateTriagePriority,
  getMostUrgent,
  isLessUrgent,
  scoreConsciousness,
  scoreHeartRate,
  scoreOxygenSaturation,
  scoreRespiratoryRate,
  scoreSystolicBp,
  scoreTemperature,
  type TriageFindingCode,
  type TriageVitals,
  toRiskBand,
} from './priority-calculator';

/** A patient whose every vital sign is squarely within the NEWS2 normal range. */
const normalVitals: TriageVitals = {
  respiratoryRate: 16,
  oxygenSaturation: 98,
  systolicBp: 120,
  heartRate: 70,
  temperature: 37,
  consciousness: 'A',
};

describe('NEWS2 per-parameter scoring', () => {
  it('scores respiratory rate by band', () => {
    expect(scoreRespiratoryRate(8)).toBe(3);
    expect(scoreRespiratoryRate(9)).toBe(1);
    expect(scoreRespiratoryRate(11)).toBe(1);
    expect(scoreRespiratoryRate(12)).toBe(0);
    expect(scoreRespiratoryRate(20)).toBe(0);
    expect(scoreRespiratoryRate(21)).toBe(2);
    expect(scoreRespiratoryRate(24)).toBe(2);
    expect(scoreRespiratoryRate(25)).toBe(3);
  });

  it('scores oxygen saturation by band', () => {
    expect(scoreOxygenSaturation(91)).toBe(3);
    expect(scoreOxygenSaturation(92)).toBe(2);
    expect(scoreOxygenSaturation(93)).toBe(2);
    expect(scoreOxygenSaturation(94)).toBe(1);
    expect(scoreOxygenSaturation(95)).toBe(1);
    expect(scoreOxygenSaturation(96)).toBe(0);
    expect(scoreOxygenSaturation(100)).toBe(0);
  });

  it('scores systolic blood pressure by band', () => {
    expect(scoreSystolicBp(90)).toBe(3);
    expect(scoreSystolicBp(91)).toBe(2);
    expect(scoreSystolicBp(100)).toBe(2);
    expect(scoreSystolicBp(101)).toBe(1);
    expect(scoreSystolicBp(110)).toBe(1);
    expect(scoreSystolicBp(111)).toBe(0);
    expect(scoreSystolicBp(219)).toBe(0);
    expect(scoreSystolicBp(220)).toBe(3);
  });

  it('scores heart rate by band', () => {
    expect(scoreHeartRate(40)).toBe(3);
    expect(scoreHeartRate(41)).toBe(1);
    expect(scoreHeartRate(50)).toBe(1);
    expect(scoreHeartRate(51)).toBe(0);
    expect(scoreHeartRate(90)).toBe(0);
    expect(scoreHeartRate(91)).toBe(1);
    expect(scoreHeartRate(110)).toBe(1);
    expect(scoreHeartRate(111)).toBe(2);
    expect(scoreHeartRate(130)).toBe(2);
    expect(scoreHeartRate(131)).toBe(3);
  });

  it('scores temperature by band', () => {
    expect(scoreTemperature(35)).toBe(3);
    expect(scoreTemperature(35.1)).toBe(1);
    expect(scoreTemperature(36)).toBe(1);
    expect(scoreTemperature(36.1)).toBe(0);
    expect(scoreTemperature(38)).toBe(0);
    expect(scoreTemperature(38.1)).toBe(1);
    expect(scoreTemperature(39)).toBe(1);
    expect(scoreTemperature(39.1)).toBe(2);
  });

  it('scores consciousness: alert is 0, everything else is 3', () => {
    expect(scoreConsciousness('A')).toBe(0);
    expect(scoreConsciousness('C')).toBe(3);
    expect(scoreConsciousness('V')).toBe(3);
    expect(scoreConsciousness('P')).toBe(3);
    expect(scoreConsciousness('U')).toBe(3);
  });
});

describe('toRiskBand', () => {
  it('maps aggregate scores to NEWS2 risk bands', () => {
    expect(toRiskBand(0, false)).toBe('low');
    expect(toRiskBand(4, false)).toBe('low');
    expect(toRiskBand(2, true)).toBe('low-medium');
    expect(toRiskBand(5, false)).toBe('medium');
    expect(toRiskBand(6, false)).toBe('medium');
    expect(toRiskBand(7, false)).toBe('high');
  });
});

describe('calculateTriagePriority', () => {
  const years = (count: number) => count * 12;

  it.each<[string, number, TriageVitals]>([
    ['infant', 8, { respiratoryRate: 36, oxygenSaturation: 98, systolicBp: 90, heartRate: 130, temperature: 37 }],
    [
      'preschooler',
      years(3),
      { respiratoryRate: 24, oxygenSaturation: 98, systolicBp: 95, heartRate: 105, temperature: 36.8 },
    ],
    [
      'schoolchild',
      years(7),
      { respiratoryRate: 20, oxygenSaturation: 98, systolicBp: 98, heartRate: 90, temperature: 36.8 },
    ],
    [
      'adolescent',
      years(14),
      { respiratoryRate: 16, oxygenSaturation: 98, systolicBp: 110, heartRate: 80, temperature: 37 },
    ],
    ['adult', years(40), { ...normalVitals, diastolicBp: 80, glasgowComaScale: 15 }],
  ])('finds nothing urgent in a healthy %s', (_patient, ageInMonths, vitals) => {
    expect(calculateTriagePriority(vitals, ageInMonths)).toMatchObject({ priority: 'IV', findings: [] });
  });

  it('assesses a patient of unknown age as an adult', () => {
    expect(calculateTriagePriority({ heartRate: 130 })).toEqual(calculateTriagePriority({ heartRate: 130 }, years(40)));
  });

  describe('limits of Priority I in the Peruvian standard (NT 042, Anexo 4)', () => {
    it.each<[TriageFindingCode, string, number, number, number]>([
      ['heartRate', 'adult', years(12), 49, 50],
      ['heartRate', 'adult', years(12), 151, 150],
      ['systolicBp', 'adult', years(12), 89, 90],
      ['systolicBp', 'adult', years(12), 221, 220],
      ['diastolicBp', 'adult', years(12), 111, 110],
      ['respiratoryRate', 'adult', years(12), 9, 10],
      ['respiratoryRate', 'adult', years(12), 36, 35],
      ['heartRate', 'infant', 11, 60, 61],
      ['heartRate', 'infant', 11, 200, 199],
      ['systolicBp', 'infant', 11, 59, 60],
      ['respiratoryRate', 'infant under 2 months', 1, 60, 59],
      ['respiratoryRate', 'infant from 2 months', 2, 50, 49],
      ['heartRate', 'preschooler', years(4), 60, 61],
      ['heartRate', 'preschooler', years(4), 180, 179],
      ['systolicBp', 'preschooler', years(4), 79, 80],
      ['respiratoryRate', 'preschooler', years(4), 41, 40],
      ['oxygenSaturation', 'infant', 11, 85, 86],
      ['oxygenSaturation', 'preschooler', years(4), 85, 86],
      ['oxygenSaturation', 'adult', years(40), 85, 86],
    ])('%s of an %s (from %i months): %i is critical and %i is not', (sign, _patient, ageInMonths, critical, limit) => {
      expect(calculateTriagePriority({ [sign]: critical }, ageInMonths)).toMatchObject({
        priority: 'I',
        findings: [{ code: sign, priority: 'I' }],
      });
      expect(calculateTriagePriority({ [sign]: limit }, ageInMonths).priority).not.toBe('I');
    });

    it('allows fast breathing with fever in preschoolers, who are still urgent', () => {
      expect(calculateTriagePriority({ respiratoryRate: 44, temperature: 37 }, years(3)).priority).toBe('I');
      expect(calculateTriagePriority({ respiratoryRate: 44, temperature: 38.7 }, years(3))).toMatchObject({
        priority: 'II',
        findings: [{ code: 'respiratoryRate', priority: 'II' }],
      });
    });

    it.each([
      ['an adult', years(40), 8, 9],
      ['a child', years(7), 14, 15],
      ['an infant, who cannot speak yet', 8, 12, 13],
    ])('takes into account the age for the Glasgow scale of %s', (_patient, ageInMonths, critical, limit) => {
      expect(calculateTriagePriority({ glasgowComaScale: critical }, ageInMonths).priority).toBe('I');
      expect(calculateTriagePriority({ glasgowComaScale: limit }, ageInMonths).priority).not.toBe('I');
    });

    it('is reached when the patient does not respond', () => {
      expect(calculateTriagePriority({ ...normalVitals, consciousness: 'U' }).priority).toBe('I');
    });
  });

  describe('Priority II', () => {
    it('is the least for any illness under 3 months of age, even without vital signs', () => {
      expect(calculateTriagePriority({}, 2)).toMatchObject({
        priority: 'II',
        findings: [{ code: 'age', priority: 'II' }],
      });
      expect(calculateTriagePriority({}, 3).priority).toBe('IV');
    });

    it('applies to a fever of 39 °C under 2 years of age', () => {
      expect(calculateTriagePriority({ temperature: 39 }, 23).priority).toBe('II');
      expect(calculateTriagePriority({ temperature: 39.2 }, 24).priority).toBe('III');
    });

    it.each<[string, TriageVitals]>([
      ['24 breaths per minute', { respiratoryRate: 24 }],
      ['oxygen saturation of 91 %', { oxygenSaturation: 91 }],
      ['temperature of 35 °C', { temperature: 35 }],
      ['Glasgow scale of 14', { glasgowComaScale: 14 }],
      ['confusion', { consciousness: 'C' }],
      ['answer only to the voice', { consciousness: 'V' }],
      ['answer only to pain', { consciousness: 'P' }],
    ])('applies to an adult with %s', (_sign, vitals) => {
      expect(calculateTriagePriority(vitals, years(40)).priority).toBe('II');
    });
  });

  describe('NEWS2', () => {
    it('is only used from 16 years of age', () => {
      expect(calculateTriagePriority(normalVitals, years(16)).news2Score).toBe(0);
      expect(calculateTriagePriority(normalVitals, years(16) - 1).news2Score).toBeNull();
    });

    it('suggests Priority III for a slight change', () => {
      expect(calculateTriagePriority({ ...normalVitals, temperature: 38.5 })).toEqual({
        priority: 'III',
        findings: [{ code: 'temperature', priority: 'III' }],
        news2Score: 1,
      });
    });

    it('suggests Priority II when several signs add up to 5 or 6 points', () => {
      // Breathing 22 (2) + oxygen saturation 93 (2) + pulse 105 (1).
      const vitals = { ...normalVitals, respiratoryRate: 22, oxygenSaturation: 93, heartRate: 105 };
      expect(calculateTriagePriority(vitals)).toEqual({
        priority: 'II',
        findings: [{ code: 'news2', priority: 'II' }],
        news2Score: 5,
      });
    });

    it('suggests Priority I when they add up to 7 points or more', () => {
      // Breathing 22 (2) + oxygen saturation 93 (2) + pulse 112 (2) + temperature 38.5 (1).
      const vitals = {
        ...normalVitals,
        respiratoryRate: 22,
        oxygenSaturation: 93,
        heartRate: 112,
        temperature: 38.5,
      };
      expect(calculateTriagePriority(vitals)).toEqual({
        priority: 'I',
        findings: [{ code: 'news2', priority: 'I' }],
        news2Score: 7,
      });
    });

    it('adds 2 points for supplemental oxygen', () => {
      const onAir = calculateTriagePriority({ ...normalVitals, oxygenSaturation: 94 });
      const onOxygen = calculateTriagePriority({ ...normalVitals, oxygenSaturation: 94, onSupplementalOxygen: true });
      expect(onOxygen.news2Score).toBe(onAir.news2Score + 2);
    });
  });

  it('gives only the reasons of the suggested priority', () => {
    expect(calculateTriagePriority({ ...normalVitals, heartRate: 155, temperature: 38.5 }).findings).toEqual([
      { code: 'heartRate', priority: 'I' },
    ]);
  });
});

describe('getMostUrgent', () => {
  it('ignores the priorities that are not known', () => {
    expect(getMostUrgent(['III', null, 'II'])).toBe('II');
    expect(getMostUrgent([null, 'IV'])).toBe('IV');
    expect(getMostUrgent([null, null])).toBeNull();
  });
});

describe('isLessUrgent', () => {
  it('compares two priorities', () => {
    expect(isLessUrgent('III', 'II')).toBe(true);
    expect(isLessUrgent('II', 'II')).toBe(false);
    expect(isLessUrgent('I', 'II')).toBe(false);
  });

  it('has nothing to compare when one is missing', () => {
    expect(isLessUrgent(null, 'II')).toBe(false);
    expect(isLessUrgent('IV', null)).toBe(false);
  });
});
