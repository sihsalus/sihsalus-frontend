import { getProblemPriority, getProblemsForPatient, type TriageProblem, triageProblems } from './triage-problems';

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
