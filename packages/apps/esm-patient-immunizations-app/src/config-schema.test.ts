import { getDefaultsFromConfigSchema } from '@openmrs/esm-framework';
import { configSchema, type ImmunizationConfigObject } from './config-schema';
import { linkConfiguredSequences } from './immunizations/utils';

const config = getDefaultsFromConfigSchema(configSchema) as ImmunizationConfigObject;

describe('NTS 246 product and routine sequence contract', () => {
  it.each([
    ['b328841a-7c35-4f39-8f64-be15ff33b7bf', [1]],
    ['7a5c2fbc-6848-44c9-b9a2-f9a37fe17ae8', [1, 2, 3]],
    ['41844230-91cc-5983-8c28-1275dda75b6f', [1, 2, 3]],
    ['964748ed-787b-5629-9469-dd49e9243421', [1, 2, 3, 11]],
    ['e1cb9975-7474-5d2c-ae81-0beb5235f26a', [12]],
    ['308fe0e6-a6c9-54a9-b499-e01e53a42b5c', [1, 2, 3]],
    ['f709d361-8e2a-5253-bd17-7bd34577aeea', [1, 2]],
    ['9f33fb25-b37e-545e-946d-202295c42ab0', [1, 2]],
    ['5c56c39a-8003-5944-ace3-f0cbdcb68c08', [1, 2, 3]],
    ['95d3c8f4-c66b-52b6-9bf7-9a55d9db0e90', [1]],
    ['857f54d2-46a0-45a1-b113-d37ad7031baa', [1]],
  ])('links OCL product %s to its routine dose labels', (vaccineUuid, expectedDoses) => {
    const [group] = linkConfiguredSequences(
      [{ vaccineUuid, vaccineName: 'Synthetic product', existingDoses: [] }],
      config.sequenceDefinitions,
    );
    expect(group.sequences.map((dose) => dose.sequenceNumber)).toEqual(expectedDoses);
  });

  it('states the condition of special-population and progressive doses', () => {
    const conditionalDoses = config.sequenceDefinitions.flatMap(({ vaccineConceptUuid, sequences }) =>
      sequences.filter(({ condition }) => condition).map(({ sequenceNumber }) => [vaccineConceptUuid, sequenceNumber]),
    );
    expect(conditionalDoses).toEqual([
      ['9f33fb25-b37e-545e-946d-202295c42ab0', 2],
      ['f0000181-0000-4000-8000-000000000181', 1],
    ]);
    expect(
      config.sequenceDefinitions.find((item) => item.vaccineConceptUuid === 'f0000180-0000-4000-8000-000000000180'),
    ).toBeUndefined();
  });

  it.each([
    ['BCG', 'b328841a-7c35-4f39-8f64-be15ff33b7bf', { catchUpEndsAtMonths: 60 }],
    ['pentavalent', '41844230-91cc-5983-8c28-1275dda75b6f', { catchUpEndsAtMonths: 84 }],
    ['IPV', '964748ed-787b-5629-9469-dd49e9243421', { catchUpEndsAtMonths: 84 }],
    ['oral polio', 'e1cb9975-7474-5d2c-ae81-0beb5235f26a', { catchUpEndsAtMonths: 60 }],
    ['rotavirus', '3789796f-95e7-5e34-b489-44ed27f4b521', { catchUpEndsAtMonths: 8, catchUpEndsAtDays: 1 }],
    ['pneumococcal', '308fe0e6-a6c9-54a9-b499-e01e53a42b5c', { catchUpEndsAtMonths: 60 }],
    ['MMR', 'f709d361-8e2a-5253-bd17-7bd34577aeea', { catchUpEndsAtMonths: 60 }],
    ['varicella', '9f33fb25-b37e-545e-946d-202295c42ab0', { catchUpEndsAtMonths: 60 }],
    ['yellow fever', 'e4be0faa-d28b-4cbc-9af3-ffac7133341a', { catchUpEndsAtMonths: 720 }],
    ['hepatitis A', '5b80bbc7-f7da-566e-9790-64b3e33794c7', { catchUpEndsAtMonths: 60 }],
    ['DPT', '80d59cb9-0eb6-5e14-93fe-dbf4867cad7d', { catchUpEndsAtMonths: 84 }],
  ])('keeps the catch-up limit of annex 2 for %s', (_name, vaccineUuid, limit) => {
    const { sequences } = config.sequenceDefinitions.find((item) => item.vaccineConceptUuid === vaccineUuid);
    for (const sequence of sequences) {
      expect(sequence).toMatchObject(limit);
    }
  });

  it('keeps routine ages as months and does not autosuggest next dates from approximate day intervals', () => {
    const ipv = config.sequenceDefinitions.find(
      (item) => item.vaccineConceptUuid === '964748ed-787b-5629-9469-dd49e9243421',
    );
    expect(ipv.sequences.map((dose) => dose.minAgeInMonths)).toEqual([2, 4, 6, 18]);
    expect(
      config.sequenceDefinitions
        .flatMap((item) => item.sequences)
        .every((dose) => dose.intervalInDaysAfterPreviousDose === undefined),
    ).toBe(true);
  });
});
