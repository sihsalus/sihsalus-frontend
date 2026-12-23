import { describe, expect, it } from 'vitest';
import { buildScheduledDoses } from './scheduled-doses';

const definitions = [
  {
    vaccineConceptUuid: 'penta',
    sequences: [
      { sequenceLabel: '1ra Dosis', sequenceNumber: 1, minAgeInMonths: 2 },
      { sequenceLabel: '2da Dosis', sequenceNumber: 2, minAgeInMonths: 4 },
      { sequenceLabel: '3ra Dosis', sequenceNumber: 3, minAgeInMonths: 8 },
    ],
  },
  { vaccineConceptUuid: 'unknown', sequences: [{ sequenceLabel: 'x', sequenceNumber: 1, minAgeInDays: 0 }] },
];
const names = new Map([['penta', 'Pentavalente']]);

describe('buildScheduledDoses', () => {
  it('separates recorded, unrecorded and upcoming doses and skips unknown vaccines', () => {
    const immunizations = [
      {
        vaccineUuid: 'penta',
        vaccineName: 'Pentavalente',
        existingDoses: [{ doseNumber: 1, occurrenceDateTime: '2026-08-01' }],
      },
    ];
    const doses = buildScheduledDoses(definitions, names, immunizations as never, 183);

    expect(doses.map(({ doseLabel, status }) => [doseLabel, status])).toEqual([
      ['1ra Dosis', 'recorded'],
      ['2da Dosis', 'notRecorded'],
      ['3ra Dosis', 'upcoming'],
    ]);
  });
});
