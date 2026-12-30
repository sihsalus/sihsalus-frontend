import { getProblemPriority, getProblemsForPatient, type TriageProblem, triageProblems } from './triage-problems';
import type { TriagePriority } from './utils/priority-calculator';

const years = (count: number) => count * 12;

const problems: Array<TriageProblem> = [
  { name: 'Hemorragia profusa', priority: 'I' },
  { name: 'Trastornos del sensorio', priority: 'II', group: 'adults' },
  { name: 'Trastornos del sensorio', priority: 'I', group: 'children' },
  { name: 'Sangrado posparto', priority: 'II', group: 'women' },
];
const getGroups = (patient: Parameters<typeof getProblemsForPatient>[1]) =>
  getProblemsForPatient(problems, patient).map(({ group }) => group ?? 'all');

describe('triageProblems', () => {
  it('has each problem once for the same patients', () => {
    const keys = triageProblems.map(({ group, name }) => `${group}: ${name}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('gives the same priority to a problem wherever it is repeated for the same patients', () => {
    const everybody = new Set(triageProblems.filter(({ group }) => group === 'all').map(({ name }) => name));
    const repeated = triageProblems.filter(({ group, name }) => group !== 'all' && everybody.has(name));
    expect(repeated).toEqual([]);
  });

  it.each<[string, number, TriagePriority]>([
    ['Coma o inconsciencia', years(40), 'I'],
    ['Emergencia hipertensiva', years(40), 'II'],
    ['Presión arterial elevada sin síntomas', years(40), 'III'],
    ['Hipertensión arterial leve no controlada', years(40), 'IV'],
    ['Resfrío común', years(40), 'V'],
    ['Lesiones agudas por agresión sexual', years(40), 'III'],
    ['Lesiones agudas por agresión sexual', years(8), 'II'],
    ['Mordedura de serpiente u otro animal ponzoñoso', years(8), 'I'],
  ])('follows the current standard: %s (%i months)', (name, ageInMonths, priority) => {
    expect(getProblemPriority(getProblemsForPatient(triageProblems, { ageInMonths }), name)).toBe(priority);
  });

  it('has names that fit in the reason for the visit', () => {
    expect(Math.max(...triageProblems.map(({ name }) => name.length))).toBeLessThanOrEqual(140);
  });
});

describe('getProblemsForPatient', () => {
  it('offers the problems of the age and sex of the patient', () => {
    expect(getGroups({ ageInMonths: years(30), gender: 'M' })).toEqual(['all', 'adults']);
    expect(getGroups({ ageInMonths: years(30), gender: 'F' })).toEqual(['all', 'adults', 'women']);
    expect(getGroups({ ageInMonths: years(18) - 1, gender: 'M' })).toEqual(['all', 'children']);
    expect(getGroups({ ageInMonths: years(10), gender: 'F' })).toEqual(['all', 'children', 'women']);
    expect(getGroups({ ageInMonths: years(10) - 1, gender: 'F' })).toEqual(['all', 'children']);
  });

  it('hides nothing from a patient whose age and sex are unknown', () => {
    expect(getGroups({ ageInMonths: null })).toEqual(['all', 'adults', 'children', 'women']);
    expect(getGroups({ ageInMonths: years(30), gender: 'U' })).toEqual(['all', 'adults', 'women']);
  });
});

describe('getProblemPriority', () => {
  it('gives the priority of a reason that is in the list, however it is written', () => {
    expect(getProblemPriority(problems, ' HEMORRAGIA PROFUSA ')).toBe('I');
  });

  it('gives the most urgent one when the age does not tell which applies', () => {
    expect(getProblemPriority(problems, 'Trastornos del sensorio')).toBe('I');
  });

  it('gives none to other reasons', () => {
    expect(getProblemPriority(problems, 'Hemorragia')).toBeNull();
    expect(getProblemPriority(problems, '')).toBeNull();
  });
});
