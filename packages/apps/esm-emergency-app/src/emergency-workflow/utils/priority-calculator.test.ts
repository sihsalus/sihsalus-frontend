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
  type TriagePriority,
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
    expect(calculateTriagePriority(vitals, ageInMonths)).toMatchObject({ priority: 'V', findings: [] });
  });

  it('assesses a patient of unknown age as an adult', () => {
    expect(calculateTriagePriority({ heartRate: 130 })).toEqual(calculateTriagePriority({ heartRate: 130 }, years(40)));
  });

  describe('numbers of the current Peruvian standard (NTS 042, Anexo 4 of RM 625-2026)', () => {
    it.each([
      ['an adult', years(40)],
      ['a child', years(7)],
      ['an infant', 8],
    ])('follows the Glasgow scale in %s', (_patient, ageInMonths) => {
      expect(calculateTriagePriority({ glasgowComaScale: 8 }, ageInMonths).priority).toBe('I');
      expect(calculateTriagePriority({ glasgowComaScale: 9 }, ageInMonths).priority).toBe('II');
      expect(calculateTriagePriority({ glasgowComaScale: 12 }, ageInMonths).priority).toBe('II');
      expect(calculateTriagePriority({ glasgowComaScale: 15 }, ageInMonths).priority).toBe('V');
    });

    it('follows the oxygen saturation of children', () => {
      for (const ageInMonths of [8, years(3), years(17)]) {
        expect(calculateTriagePriority({ oxygenSaturation: 89 }, ageInMonths).priority).toBe('I');
        expect(calculateTriagePriority({ oxygenSaturation: 90 }, ageInMonths).priority).toBe('II');
        expect(calculateTriagePriority({ oxygenSaturation: 93 }, ageInMonths).priority).toBe('II');
      }
      expect(calculateTriagePriority({ oxygenSaturation: 94 }, years(3)).priority).toBe('V');
    });

    it.each<[string, number, number, TriagePriority]>([
      ['a newborn', 1, 38, 'II'],
      ['an infant under 6 months', 5, 38, 'III'],
      ['an infant from 6 months', 6, 38.5, 'V'],
      ['a schoolchild', years(8), 39, 'V'],
      ['a schoolchild', years(8), 39.1, 'III'],
      ['an adult', years(40), 38.6, 'V'],
      ['an adult', years(40), 39.1, 'III'],
      ['an adult', years(40), 35, 'III'],
    ])('gives %s (%i months) with only %d °C its priority', (_patient, ageInMonths, temperature, priority) => {
      expect(calculateTriagePriority({ temperature }, ageInMonths).priority).toBe(priority);
    });
  });

  describe('Priority I', () => {
    it.each<[TriageFindingCode, string, number, number, number]>([
      ['oxygenSaturation', 'adult', years(40), 85, 86],
      ['respiratoryRate', 'adult', years(40), 9, 10],
      ['respiratoryRate', 'adult', years(40), 36, 35],
      ['respiratoryRate', 'preschooler', years(3), 9, 10],
      ['systolicBp', 'infant', 11, 59, 60],
      ['systolicBp', 'preschooler', years(4), 79, 80],
      ['systolicBp', 'schoolchild', years(7), 83, 84],
      ['systolicBp', 'adolescent', years(14), 89, 90],
      ['heartRate', 'infant', 11, 60, 61],
      ['heartRate', 'adolescent', years(14), 49, 50],
    ])('%s of an %s (%i months): %i is critical and %i is not', (sign, _patient, ageInMonths, critical, limit) => {
      expect(calculateTriagePriority({ [sign]: critical }, ageInMonths)).toMatchObject({
        priority: 'I',
        findings: [{ code: sign, priority: 'I' }],
      });
      expect(calculateTriagePriority({ [sign]: limit }, ageInMonths).priority).not.toBe('I');
    });

    it('is reached by an adult with hypotension when the pulse is also altered', () => {
      expect(calculateTriagePriority({ ...normalVitals, systolicBp: 88 }).priority).toBe('II');
      for (const heartRate of [48, 104]) {
        expect(calculateTriagePriority({ ...normalVitals, heartRate, systolicBp: 88 })).toMatchObject({
          priority: 'I',
          findings: [{ code: 'systolicBp' }, { code: 'heartRate' }],
        });
      }
    });

    it('is reached when the patient does not respond', () => {
      expect(calculateTriagePriority({ ...normalVitals, consciousness: 'U' }).priority).toBe('I');
    });
  });

  describe('Priority II', () => {
    it.each([
      ['a newborn', 1, 60, 59],
      ['an infant', 8, 50, 49],
      ['a preschooler', years(3), 40, 39],
      ['a schoolchild', years(7), 30, 29],
    ])('applies to the fast breathing of %s', (_patient, ageInMonths, fast, normal) => {
      expect(calculateTriagePriority({ respiratoryRate: fast }, ageInMonths).priority).toBe('II');
      expect(calculateTriagePriority({ respiratoryRate: normal }, ageInMonths).priority).not.toBe('II');
    });

    it('applies to a child whose pulse is fast without fever', () => {
      expect(calculateTriagePriority({ heartRate: 150, temperature: 37 }, years(3)).priority).toBe('II');
      expect(calculateTriagePriority({ heartRate: 150, temperature: 38.5 }, years(3)).priority).toBe('III');
      expect(calculateTriagePriority({ heartRate: 185, temperature: 38.5 }, years(3)).priority).toBe('II');
    });

    it('applies to a newborn who is cold', () => {
      expect(calculateTriagePriority({ temperature: 35.4 }, 1).priority).toBe('II');
    });

    it.each<[string, TriageVitals]>([
      ['25 breaths per minute', { respiratoryRate: 25 }],
      ['oxygen saturation of 91 %', { oxygenSaturation: 91 }],
      ['systolic pressure of 90', { systolicBp: 90 }],
      ['pulse of 135', { heartRate: 135 }],
      ['Glasgow scale of 14', { glasgowComaScale: 14 }],
      ['confusion', { consciousness: 'C' }],
      ['answer only to the voice', { consciousness: 'V' }],
      ['answer only to pain', { consciousness: 'P' }],
    ])('applies to an adult with %s', (_sign, vitals) => {
      expect(calculateTriagePriority(vitals, years(40)).priority).toBe('II');
    });
  });

  it.each<[string, TriageVitals, TriagePriority]>([
    ['139/89', { systolicBp: 139, diastolicBp: 89 }, 'V'],
    ['140/80', { systolicBp: 140, diastolicBp: 80 }, 'IV'],
    ['130/92', { systolicBp: 130, diastolicBp: 92 }, 'IV'],
    ['160/90', { systolicBp: 160, diastolicBp: 90 }, 'III'],
    ['150/100', { systolicBp: 150, diastolicBp: 100 }, 'III'],
    ['225/110', { systolicBp: 225, diastolicBp: 110 }, 'II'],
  ])('separates a slightly high pressure from a high one: %s', (_pressure, vitals, priority) => {
    expect(calculateTriagePriority(vitals, years(50)).priority).toBe(priority);
  });

  describe('NEWS2', () => {
    it('is only used from 16 years of age', () => {
      expect(calculateTriagePriority(normalVitals, years(16)).news2Score).toBe(0);
      expect(calculateTriagePriority(normalVitals, years(16) - 1).news2Score).toBeNull();
    });

    it('suggests Priority IV for a slight change, and III when it is greater', () => {
      expect(calculateTriagePriority({ ...normalVitals, heartRate: 95 })).toEqual({
        priority: 'IV',
        findings: [{ code: 'heartRate', priority: 'IV' }],
        news2Score: 1,
      });
      expect(calculateTriagePriority({ ...normalVitals, heartRate: 115 }).priority).toBe('III');
      expect(
        calculateTriagePriority({ ...normalVitals, heartRate: 95, oxygenSaturation: 95, temperature: 38.5 }).priority,
      ).toBe('III');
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
    expect(calculateTriagePriority({ ...normalVitals, heartRate: 135, temperature: 38.5 }).findings).toEqual([
      { code: 'heartRate', priority: 'II' },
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
