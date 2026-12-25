import { getDefaultsFromConfigSchema } from '@openmrs/esm-framework';
import dayjs from 'dayjs';
import { configSchema, type ImmunizationConfigObject } from '../config-schema';
import type { ExistingDoses, ImmunizationGrouped } from '../types';
import {
  buildScheduledDoses,
  findIntervalConflict,
  getPendingAges,
  groupByAge,
  type ScheduledAge,
  type ScheduledDose,
} from './scheduled-doses';

const { sequenceDefinitions } = getDefaultsFromConfigSchema(configSchema) as ImmunizationConfigObject;

const uuids = {
  AMA: 'e4be0faa-d28b-4cbc-9af3-ffac7133341a',
  APO: 'e1cb9975-7474-5d2c-ae81-0beb5235f26a',
  BCG: 'b328841a-7c35-4f39-8f64-be15ff33b7bf',
  DPT: '80d59cb9-0eb6-5e14-93fe-dbf4867cad7d',
  HvA: '5b80bbc7-f7da-566e-9790-64b3e33794c7',
  HvB: '7a5c2fbc-6848-44c9-b9a2-f9a37fe17ae8',
  'Influenza adulto': '95d3c8f4-c66b-52b6-9bf7-9a55d9db0e90',
  'Influenza pediátrica': '5c56c39a-8003-5944-ace3-f0cbdcb68c08',
  IPV: '964748ed-787b-5629-9469-dd49e9243421',
  Neumococo: '308fe0e6-a6c9-54a9-b499-e01e53a42b5c',
  Nirsevimab: 'f0000181-0000-4000-8000-000000000181',
  Pentavalente: '41844230-91cc-5983-8c28-1275dda75b6f',
  Rotavirus: '3789796f-95e7-5e34-b489-44ed27f4b521',
  SPR: 'f709d361-8e2a-5253-bd17-7bd34577aeea',
  Varicela: '9f33fb25-b37e-545e-946d-202295c42ab0',
  VPH: '857f54d2-46a0-45a1-b113-d37ad7031baa',
};
const bivalentHpv = 'ee7f0ccd-0691-4f21-bc41-ace6e3a262d0';
const vaccineNames = new Map(Object.entries(uuids).map(([name, uuid]) => [uuid, name]));

const birthDate = '2024-01-31';

function record(vaccineUuid: string, ...doses: Array<Partial<ExistingDoses>>): ImmunizationGrouped {
  return {
    vaccineUuid,
    vaccineName: vaccineNames.get(vaccineUuid),
    existingDoses: doses.map((dose, index) => ({
      immunizationObsUuid: `dose-${index}`,
      status: 'completed',
      ...dose,
    })) as Array<ExistingDoses>,
  };
}

function schedule(today: string, ...immunizations: Array<ImmunizationGrouped>) {
  return buildScheduledDoses(sequenceDefinitions, vaccineNames, immunizations, birthDate, dayjs(today));
}

function dosesByAge(ages: Array<ScheduledAge>) {
  return ages.map(({ ageInYears, ageLabel, doses }) => [
    ageInYears ?? ageLabel,
    doses.map(({ doseNumber, vaccineName }) => `${vaccineName} ${doseNumber}`),
  ]);
}

function statusesOf(doses: Array<ScheduledDose>, vaccineUuid: string) {
  return doses.filter((dose) => dose.vaccineUuid === vaccineUuid).map((dose) => dose.status);
}

describe('buildScheduledDoses', () => {
  it('lists the child schedule of NTS 246 (§6.2.2) by age in months', () => {
    const dosesByAge: Record<number, Array<string>> = {};
    for (const { doseNumber, start, vaccineName } of schedule('2024-01-31')) {
      // Rounded because the birth date is the last day of a month.
      const months = Math.round(dayjs(start).diff(dayjs(birthDate), 'day') / 30.4375);
      dosesByAge[months] = [...(dosesByAge[months] ?? []), `${vaccineName} ${doseNumber}`].sort();
    }

    expect(dosesByAge).toEqual({
      0: ['BCG 1', 'HvB 1', 'Nirsevimab 1'],
      2: ['IPV 1', 'Neumococo 1', 'Pentavalente 1', 'Rotavirus 1'],
      4: ['IPV 2', 'Neumococo 2', 'Pentavalente 2', 'Rotavirus 2'],
      6: ['IPV 3', 'Influenza pediátrica 1', 'Pentavalente 3'],
      7: ['Influenza pediátrica 2'],
      12: ['Influenza pediátrica 3', 'Neumococo 3', 'SPR 1', 'Varicela 1'],
      15: ['AMA 1', 'HvA 1'],
      18: ['DPT 11', 'IPV 11', 'SPR 2'],
      24: ['Influenza pediátrica 3', 'Varicela 2'],
      36: ['Influenza adulto 1'],
      48: ['APO 12', 'DPT 12', 'Influenza adulto 1'],
      108: ['VPH 1'],
    });
  });

  it('separates recorded, unrecorded and upcoming doses, and ignores doses that were not administered', () => {
    const doses = schedule(
      '2024-06-15',
      record(uuids.Pentavalente, { doseNumber: 1, occurrenceDateTime: '2024-04-01' }),
      record(uuids.IPV, { doseNumber: 1, occurrenceDateTime: '2024-04-01', status: 'not-done' }),
    );

    expect(statusesOf(doses, uuids.Pentavalente)).toEqual(['recorded', 'notRecorded', 'upcoming']);
    expect(statusesOf(doses, uuids.IPV)).toEqual(['notRecorded', 'notRecorded', 'upcoming', 'upcoming']);
    expect(doses.find((dose) => dose.vaccineUuid === uuids.Pentavalente).administeredOn).toBe('2024-04-01');
  });

  it.each([
    ['2024-09-30', 'notRecorded'],
    ['2024-10-01', 'outOfAge'],
  ])('allows rotavirus until eight months and zero days (%s)', (today, status) => {
    const doses = schedule(today);
    expect(statusesOf(doses, uuids.Rotavirus)).toEqual([status, status]);
  });

  it('shows the last day of an unrecorded dose only when less than a year remains', () => {
    const doses = schedule('2024-06-15');
    const lastDay = (vaccineUuid: string) => doses.find((dose) => dose.vaccineUuid === vaccineUuid).lastDay;

    expect(dayjs(lastDay(uuids.Rotavirus)).format('YYYY-MM-DD')).toBe('2024-09-30');
    expect(lastDay(uuids.Pentavalente)).toBeUndefined();
  });

  it('matches yearly doses by the age at administration, whatever number was recorded', () => {
    const doses = schedule(
      '2026-03-01',
      record(uuids['Influenza pediátrica'], { doseNumber: 1, occurrenceDateTime: '2025-04-10' }),
    ).filter((dose) => dose.vaccineUuid === uuids['Influenza pediátrica'] && dose.ageInYears);

    expect(doses.map(({ ageInYears, status }) => [ageInYears, status])).toEqual([
      [1, 'recorded'],
      [2, 'notRecorded'],
    ]);
  });

  it('never reports conditional doses as missing and drops them after their age limit', () => {
    expect(statusesOf(schedule('2024-02-10'), uuids.Nirsevimab)).toEqual(['conditional']);
    expect(statusesOf(schedule('2024-07-31'), uuids.Nirsevimab)).toEqual([]);
    expect(statusesOf(schedule('2026-03-01'), uuids.Varicela)).toEqual(['notRecorded', 'conditional']);
  });

  it('lets a conditional dose be recorded only from its age', () => {
    const isDue = (today: string) =>
      schedule(today).find((dose) => dose.vaccineUuid === uuids.Varicela && dose.doseNumber === 2).isDue;

    expect(isDue('2026-01-30')).toBe(false);
    expect(isDue('2026-01-31')).toBe(true);
  });

  it('counts equivalent products', () => {
    const doses = schedule('2034-01-01', record(bivalentHpv, { doseNumber: 1, occurrenceDateTime: '2033-05-02' }));
    expect(statusesOf(doses, uuids.VPH)).toEqual(['recorded']);
  });
});

describe('groupByAge', () => {
  it('puts the yearly doses with the others that can be given from the same day', () => {
    expect(dosesByAge(groupByAge(schedule('2024-01-31')))).toEqual([
      ['Recién nacido; primeras 24 horas', ['BCG 1', 'HvB 1']],
      ['Recién nacido', ['Nirsevimab 1']],
      ['2 meses', ['IPV 1', 'Neumococo 1', 'Pentavalente 1', 'Rotavirus 1']],
      ['4 meses', ['IPV 2', 'Neumococo 2', 'Pentavalente 2', 'Rotavirus 2']],
      ['6 meses', ['Influenza pediátrica 1', 'IPV 3', 'Pentavalente 3']],
      ['7 meses', ['Influenza pediátrica 2']],
      ['12 meses', ['Influenza pediátrica 3', 'Neumococo 3', 'SPR 1', 'Varicela 1']],
      ['15 meses', ['AMA 1', 'HvA 1']],
      ['18 meses', ['DPT 11', 'IPV 11', 'SPR 2']],
      ['2 años', ['Influenza pediátrica 3', 'Varicela 2']],
      [3, ['Influenza adulto 1']],
      ['4 años', ['APO 12', 'DPT 12', 'Influenza adulto 1']],
      ['9 años', ['VPH 1']],
    ]);
  });
});

describe('getPendingAges', () => {
  it('leaves the doses that can be recorded today and the ones of the next age', () => {
    const doses = schedule(
      '2024-04-10',
      record(uuids.BCG, { doseNumber: 1, occurrenceDateTime: '2024-02-01' }),
      record(
        uuids.Rotavirus,
        { doseNumber: 1, occurrenceDateTime: '2024-04-01' },
        { doseNumber: 2, occurrenceDateTime: '2024-04-05' },
      ),
    );

    expect(dosesByAge(getPendingAges(groupByAge(doses)))).toEqual([
      ['Recién nacido', ['Nirsevimab 1']],
      ['2 meses', ['IPV 1', 'Neumococo 1', 'Pentavalente 1']],
      ['4 meses', ['IPV 2', 'Neumococo 2', 'Pentavalente 2']],
    ]);
  });
});

describe('findIntervalConflict', () => {
  const findConflict = (vaccineUuid: string, date: string, recorded: ImmunizationGrouped, editedDoseUuid?: string) =>
    findIntervalConflict(sequenceDefinitions, [recorded], vaccineUuid, dayjs(date).toDate(), editedDoseUuid);

  it.each([
    ['2026-03-28', true],
    ['2026-03-29', false],
  ])('requires four weeks between doses of the same vaccine (%s)', (date, hasConflict) => {
    const recorded = record(uuids.Pentavalente, { doseNumber: 1, occurrenceDateTime: '2026-03-01' });
    expect(Boolean(findConflict(uuids.Pentavalente, date, recorded))).toBe(hasConflict);
  });

  it.each([
    ['the same day', '2026-03-10', false],
    ['three weeks later', '2026-03-31', true],
    ['three weeks earlier', '2026-02-17', true],
    ['a month later', '2026-04-10', false],
  ])('separates live vaccines by a month, except on the same day (%s)', (_case, date, hasConflict) => {
    const recorded = record(uuids.SPR, { doseNumber: 1, occurrenceDateTime: '2026-03-10' });
    expect(Boolean(findConflict(uuids.AMA, date, recorded))).toBe(hasConflict);
    expect(findConflict(uuids.HvA, date, recorded)).toBeNull();
  });

  it('ignores the dose being edited and doses that were not administered', () => {
    const recorded = record(
      uuids.Pentavalente,
      { doseNumber: 1, occurrenceDateTime: '2026-03-01' },
      { doseNumber: 2, occurrenceDateTime: '2026-03-02', status: 'not-done' },
    );
    expect(findConflict(uuids.Pentavalente, '2026-03-05', recorded, 'dose-0')).toBeNull();
  });
});
