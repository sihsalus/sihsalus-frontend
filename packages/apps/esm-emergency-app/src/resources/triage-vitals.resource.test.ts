import { type FetchResponse, getDefaultsFromConfigSchema, openmrsFetch, useConfig } from '@openmrs/esm-framework';
import { renderHook, waitFor } from '@testing-library/react';
import { type Config, configSchema } from '../config-schema';
import { useTriageVitals } from './triage-vitals.resource';

const mockOpenmrsFetch = vi.mocked(openmrsFetch);
const config = getDefaultsFromConfigSchema(configSchema) as Config;
const { concepts, encounterTypeUuid } = config.triageEncounter;

function getTriage(
  encounterDatetime: string,
  values: Array<[conceptUuid: string, value: unknown, voided?: boolean]>,
  changes = {},
) {
  return {
    encounterDatetime,
    encounterType: { uuid: encounterTypeUuid },
    voided: false,
    obs: values.map(([uuid, value, voided = false]) => ({ concept: { uuid }, value, voided })),
    ...changes,
  };
}

/** Each test reads another visit because the answers are cached. */
async function readVitals(visitUuid: string, ...encounters: Array<unknown>) {
  mockOpenmrsFetch.mockResolvedValue({ data: { encounters } } as FetchResponse);
  const { result } = renderHook(() => useTriageVitals(visitUuid));
  await waitFor(() => expect(result.current.isLoading).toBe(false));
  return result.current;
}

describe('useTriageVitals', () => {
  beforeEach(() => {
    vi.mocked(useConfig<Config>).mockReturnValue(config);
    mockOpenmrsFetch.mockReset();
  });

  it('reads the vital signs and when they were recorded', async () => {
    const { recordedAt, vitals } = await readVitals(
      'one-record',
      getTriage('2026-08-12T14:00:00.000Z', [
        [concepts.systolicBloodPressureUuid, 118],
        [concepts.diastolicBloodPressureUuid, 76],
        [concepts.pulseUuid, 82],
        [concepts.respiratoryRateUuid, 18],
        [concepts.oxygenSaturationUuid, 97],
        [concepts.temperatureUuid, 36.9],
        [concepts.glasgowTotalUuid, 15],
      ]),
    );

    expect(recordedAt).toBe('2026-08-12T14:00:00.000Z');
    expect(vitals).toEqual({
      systolicBp: 118,
      diastolicBp: 76,
      heartRate: 82,
      respiratoryRate: 18,
      oxygenSaturation: 97,
      temperature: 36.9,
      glasgowComaScale: 15,
    });
    expect(mockOpenmrsFetch.mock.calls[0][0]).toContain('/visit/one-record?v=custom:');
  });

  it('takes the last value of each sign when triage is recorded more than once', async () => {
    const { earlierTimes, recordedAt, vitals } = await readVitals(
      'two-records',
      getTriage('2026-08-12T14:00:00.000Z', [
        [concepts.pulseUuid, 130],
        [concepts.temperatureUuid, 39.4],
      ]),
      getTriage('2026-08-12T14:20:00.000Z', [[concepts.pulseUuid, 96]]),
    );

    expect(recordedAt).toBe('2026-08-12T14:20:00.000Z');
    expect(vitals).toMatchObject({ heartRate: 96, temperature: 39.4 });
    // It was not measured again.
    expect(earlierTimes).toEqual({ temperature: '2026-08-12T14:00:00.000Z' });
  });

  it('ignores what was deleted and what is not triage', async () => {
    const { recordedAt, vitals } = await readVitals(
      'other-records',
      getTriage('2026-08-12T14:30:00.000Z', [[concepts.pulseUuid, 40]], { encounterType: { uuid: 'consultation' } }),
      getTriage('2026-08-12T14:20:00.000Z', [[concepts.pulseUuid, 200]], { voided: true }),
      getTriage('2026-08-12T14:00:00.000Z', [
        [concepts.pulseUuid, 180, true],
        [concepts.pulseUuid, 80],
      ]),
    );

    expect(recordedAt).toBe('2026-08-12T14:00:00.000Z');
    expect(vitals.heartRate).toBe(80);
  });

  it('has nothing to read without a visit', () => {
    const { result } = renderHook(() => useTriageVitals(undefined));
    expect(result.current).toMatchObject({ hasFailed: false, isLoading: false, recordedAt: null });
    expect(mockOpenmrsFetch).not.toHaveBeenCalled();
  });

  it('says that the vital signs could not be read', async () => {
    mockOpenmrsFetch.mockRejectedValue(new Error('synthetic failure'));
    const { result } = renderHook(() => useTriageVitals('unavailable'));
    await waitFor(() => expect(result.current.hasFailed).toBe(true));
    expect(result.current.recordedAt).toBeNull();
  });
});
