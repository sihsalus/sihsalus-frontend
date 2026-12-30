import { openmrsFetch, useConfig } from '@openmrs/esm-framework';
import { renderHook, waitFor } from '@testing-library/react';
import type { PropsWithChildren } from 'react';
import { SWRConfig } from 'swr';

import { useBirthPlan } from './useBirthPlan';
import { useCurrentPregnancy } from './useCurrentPregnancy';
import { useDelivery } from './useDelivery';
import { usePartograph } from './usePartograph';

vi.mock('@openmrs/esm-framework', async (original) => ({
  ...(await original<typeof import('@openmrs/esm-framework')>()),
  useOpenmrsFetchAll: (await import('../../../../libs/esm-react-utils/src/useOpenmrsFetchAll')).useOpenmrsFetchAll,
}));

const wrapper = ({ children }: PropsWithChildren) => (
  <SWRConfig value={{ provider: () => new Map(), shouldRetryOnError: false }}>{children}</SWRConfig>
);
const answer = (concept: string, value: unknown, display = '') => ({
  uuid: `${concept}-answer`,
  concept: { uuid: concept },
  display: `${concept}: ${display}`,
  value,
});
const encounter = (form: string, encounterDatetime: string, obs: unknown[] = []) => ({
  uuid: `${form}-${encounterDatetime}`,
  encounterDatetime,
  form: { uuid: `${form}-uuid`, name: form },
  obs,
});
let maternalCare: unknown[];
let hospitalCare: unknown[];

beforeEach(() => {
  maternalCare = [];
  hospitalCare = [];
  vi.mocked(useConfig).mockReturnValue({
    encounterTypes: { prenatalControl: 'maternal-type', hospitalization: 'hospital-type' },
    formsList: {
      currentPregnancy: 'PREGNANCY',
      birthPlanForm: 'PLAN',
      deliveryOrAbortion: 'DELIVERY',
      SummaryOfLaborAndPostpartum: 'SUMMARY',
    },
    pregnancyEpisode: {
      lastMenstrualPeriodConceptUuid: 'last-period',
      terminationDateConceptUuid: 'termination',
      deliveryDateConceptUuid: 'delivery',
    },
    birthPlan: {
      encounterTypeUuid: 'maternal-type',
      consultationForms: ['PLAN-1', 'PLAN-2'],
      deliveryPlaceConceptUuid: 'place',
      transportConceptUuid: 'transport',
    },
    partography: { encounterTypeUuid: 'hospital-type', formUuid: 'MONITORING', progressConceptUuid: 'progress' },
  });
  vi.mocked(openmrsFetch).mockImplementation(
    async (url) =>
      ({
        data: { results: String(url).includes('encounterType=hospital-type') ? hospitalCare : maternalCare, links: [] },
      }) as Awaited<ReturnType<typeof openmrsFetch>>,
  );
});

it('counts the care given on the day of a pregnancy recorded without last menstrual period', async () => {
  maternalCare = [encounter('PREGNANCY', '2026-05-10T15:00:00Z')];
  const { result } = renderHook(() => useCurrentPregnancy('synthetic-mother'), { wrapper });
  await waitFor(() => expect(result.current.isLoading).toBe(false));
  expect(new Date(result.current.pregnancyStartDate ?? '').getTime()).toBeLessThan(
    new Date('2026-05-10T14:00:00Z').getTime(),
  );
});

it('puts together a birth plan written one consultation at a time', async () => {
  maternalCare = [
    encounter('PREGNANCY', '2026-05-10T15:00:00Z', [answer('last-period', '2026-03-05')]),
    encounter('PLAN-1', '2026-08-01T15:00:00Z', [answer('place', { uuid: 'hospital' }, 'Hospital')]),
    encounter('PLAN-2', '2026-09-01T15:00:00Z', [answer('transport', { uuid: 'car' }, 'Carro')]),
    encounter('PLAN', '2024-01-01T15:00:00Z', [answer('place', { uuid: 'home' }, 'Domicilio')]),
  ];
  const { result } = renderHook(() => useBirthPlan('synthetic-mother'), { wrapper });
  await waitFor(() => expect(result.current.hasBirthPlan).toBe(true));
  expect(result.current).toMatchObject({
    deliveryPlace: 'Hospital',
    encounterUuid: 'PLAN-2-2026-09-01T15:00:00Z',
    formUuid: 'PLAN-2-uuid',
    planDate: '2026-09-01T15:00:00Z',
    transport: 'Carro',
  });
});

it('takes the delivery of the current pregnancy from either form', async () => {
  maternalCare = [
    encounter('PREGNANCY', '2026-05-10T15:00:00Z', [answer('last-period', '2026-03-05')]),
    encounter('DELIVERY', '2024-02-01T15:00:00Z', [answer('termination', '2024-02-01T10:00:00.000+0000')]),
  ];
  hospitalCare = [encounter('SUMMARY', '2026-12-08T15:00:00Z', [answer('delivery', '2026-12-08T10:00:00.000+0000')])];
  const { result } = renderHook(() => useDelivery('synthetic-mother'), { wrapper });
  await waitFor(() => expect(result.current.deliveryDate).toBe('2026-12-08T10:00:00.000+0000'));
});

it('shows the monitoring of labour even when nobody has recorded the pregnancy', async () => {
  hospitalCare = [
    encounter('MONITORING', '2026-12-08T09:00:00Z', [
      { ...answer('progress', null), obsDatetime: '2026-12-08T09:00:00Z', groupMembers: [answer('fetal-rate', 140)] },
      { ...answer('progress', null), uuid: 'empty', groupMembers: [] },
      answer('other', 'text'),
    ]),
    encounter('ANOTHER FORM', '2026-12-08T09:00:00Z', [
      { ...answer('progress', null), uuid: 'not-ours', groupMembers: [answer('fetal-rate', 90)] },
    ]),
  ];
  const { result } = renderHook(() => usePartograph('synthetic-mother'), { wrapper });
  await waitFor(() => expect(result.current.encounters).toHaveLength(1));
  expect(result.current.encounters[0].uuid).toBe('progress-answer');
});
