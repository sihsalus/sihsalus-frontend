import { type NameUse } from '@openmrs/esm-globals';
import { describe, expect, it } from 'vitest';
import { formatPatientName, getPatientCardIdentifiers, getPatientName, selectPreferredName } from './patient-helpers';
import {
  familyNameOnly,
  givenNameOnly,
  mockPatientWithMultipleNames,
  mockPatientWithNickAndOfficialName,
  mockPatientWithNoName,
  mockPatientWithOfficialName,
  nameWithFormat,
  nameWithoutFormat,
} from './patient-helpers.test.data';

describe('Formatted display name', () => {
  it.each([
    [nameWithFormat, 'Wilson, John'],
    [nameWithoutFormat, 'Given Middle Family Name'],
    [familyNameOnly, 'Family Name'],
    [givenNameOnly, 'Given'],
    [mockPatientWithNoName, ''],
  ])('Is formatted name text if present else default name format', (name, expected) => {
    const result = formatPatientName(name);
    expect(result).toBe(expected);
  });
});

describe('Patient display name', () => {
  it.each([
    [mockPatientWithMultipleNames, 'Smith, John Murray'],
    [mockPatientWithOfficialName, 'My Actual Name'],
    [mockPatientWithNickAndOfficialName, 'My Official Name'],
  ])('Is selected from usual name or official name', (patient, expected) => {
    const result = getPatientName(patient);
    expect(result).toBe(expected);
  });
});

const usual: NameUse = 'usual';
const official: NameUse = 'official';
const maiden: NameUse = 'maiden';
const nickname: NameUse = 'nickname';
const temp: NameUse = 'temp';

describe('Preferred patient name', () => {
  it.each([
    [mockPatientWithMultipleNames, [], 'id-of-usual-name-1'],
    [mockPatientWithMultipleNames, [usual], 'id-of-usual-name-1'],
    [mockPatientWithMultipleNames, [usual, official], 'id-of-usual-name-1'],
    [mockPatientWithMultipleNames, [official], 'id-of-official-name-1'],
    [mockPatientWithMultipleNames, [official, usual], 'id-of-official-name-1'],
    [mockPatientWithMultipleNames, [maiden, usual, official], 'id-of-maiden-name-1'],
    [mockPatientWithOfficialName, [usual, official], 'id-of-usual-name-1'],
    [mockPatientWithNickAndOfficialName, [nickname, official], 'id-of-nickname-1'],
  ])('Is selected according to preferred usage', (patient, preferredUsage, expectedNameId) => {
    const result = selectPreferredName(patient, ...preferredUsage);
    expect(result?.id).toBe(expectedNameId);
  });
});

describe('Preferred patient name', () => {
  it.each([
    [mockPatientWithMultipleNames, [temp]],
    [mockPatientWithNoName, [usual]],
    [mockPatientWithNoName, []],
  ])('Is empty if preferred name is not present.', (patient, preferredUsage) => {
    const result = selectPreferredName(patient, ...preferredUsage);
    expect(result).toBeUndefined();
  });
});

describe('Identifiers of the patient card', () => {
  const history = { type: { text: 'N° Historia Clínica' }, value: '100005I' };
  const historyByCode = { type: { coding: [{ code: 'x', display: 'Clinical History' }] }, value: '100006G' };
  const dni = { type: { text: 'DNI' }, value: '79000001' };
  const birthCertificate = { type: { text: 'CNV' }, value: '1000000001' };
  const identifiersOf = (...identifier: Array<fhir.Identifier>) =>
    getPatientCardIdentifiers({ resourceType: 'Patient', identifier });

  it('leaves out the clinical history number beside an identity document', () => {
    expect(identifiersOf(history, dni, birthCertificate)).toEqual([dni, birthCertificate]);
    expect(identifiersOf(historyByCode, dni)).toEqual([dni]);
  });

  it('shows the clinical history number of a patient without documents', () => {
    expect(identifiersOf(history)).toEqual([history]);
    expect(identifiersOf(history, { type: { text: 'DNI' }, value: '' })).toEqual([history]);
  });

  it('has nothing to show without identifiers', () => {
    expect(getPatientCardIdentifiers({ resourceType: 'Patient' })).toEqual([]);
  });
});
