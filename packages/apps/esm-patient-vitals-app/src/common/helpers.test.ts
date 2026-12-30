import { assessValue, getLatestMeasurements } from './helpers';

describe('assessValue', () => {
  it('treats zero as a valid value when evaluating ranges', () => {
    expect(
      assessValue(0, {
        hiNormal: 10,
        hiAbsolute: 20,
        hiCritical: 15,
        lowNormal: 1,
        lowAbsolute: 0,
        lowCritical: 0,
      }),
    ).toBe('critically_low');
  });

  it('never marks a value inside the normal range as critical', () => {
    // SpO2-style range where the critical threshold overlaps the normal maximum
    const spo2Range = {
      hiNormal: 100,
      hiAbsolute: 100,
      hiCritical: 100,
      lowNormal: 95,
      lowAbsolute: 0,
      lowCritical: 90,
    };

    expect(assessValue(100, spo2Range)).toBe('normal');
    expect(assessValue(96, spo2Range)).toBe('normal');
    expect(assessValue(92, spo2Range)).toBe('low');
    expect(assessValue(90, spo2Range)).toBe('critically_low');
  });

  it('still marks values at or above a critical threshold outside the normal range', () => {
    const temperatureRange = {
      hiNormal: 37.5,
      hiAbsolute: 43,
      hiCritical: 40,
      lowNormal: 36,
      lowAbsolute: 25,
      lowCritical: 35,
    };

    expect(assessValue(40, temperatureRange)).toBe('critically_high');
    expect(assessValue(38, temperatureRange)).toBe('high');
    expect(assessValue(37, temperatureRange)).toBe('normal');
  });
});

describe('getLatestMeasurements', () => {
  const growthControl = { id: 'control', date: '2026-12-23T14:04:00.000Z', weight: 7.4, height: 66, bmi: 17 };
  const triage = {
    id: 'triage',
    date: '2026-12-23T13:40:00.000Z',
    temperature: 38.2,
    temperatureRenderInterpretation: 'high' as const,
    pulse: 130,
    weight: 7.3,
  };

  it('keeps what triage measured before the growth control and tells when', () => {
    expect(getLatestMeasurements([growthControl, triage], 12)).toEqual({
      date: growthControl.date,
      values: expect.objectContaining({
        weight: 7.4,
        height: 66,
        temperature: 38.2,
        temperatureRenderInterpretation: 'high',
        pulse: 130,
      }),
      recordedAt: { pulse: triage.date, temperature: triage.date },
    });
  });

  it('does not present older measurements as current', () => {
    const yesterday = { ...triage, date: '2026-12-22T13:40:00.000Z' };

    const result = getLatestMeasurements([growthControl, yesterday], 12);

    expect(result.values.temperature).toBeUndefined();
    expect(result.recordedAt).toEqual({});
  });

  it('never combines two readings of the blood pressure', () => {
    const complete = { id: 'complete', date: '2026-12-23T13:00:00.000Z', systolic: 120, diastolic: 80 };
    const partial = { id: 'partial', date: '2026-12-23T14:00:00.000Z', systolic: 90 };

    expect(getLatestMeasurements([partial, complete], 12).values).toEqual(
      expect.objectContaining({ systolic: 90, diastolic: undefined }),
    );
  });

  it('is dated by a record with measurements, not by a note', () => {
    const note = { id: 'note', date: '2026-12-23T15:00:00.000Z', note: 'Synthetic note' };

    expect(getLatestMeasurements([note, growthControl], 12).date).toBe(growthControl.date);
    expect(getLatestMeasurements([note], 12)).toBeUndefined();
    expect(getLatestMeasurements(undefined, 12)).toBeUndefined();
  });
});
