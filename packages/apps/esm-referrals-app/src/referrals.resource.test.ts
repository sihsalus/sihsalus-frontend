import { openmrsFetch } from '@openmrs/esm-framework';

import { CounterReferralExistsError, mapReferrals, saveCounterReferral } from './referrals.resource';
import { bundle, config } from './test-data';

const { concepts } = config;
const answer = { encounterUuid: 'referral-uuid', response: ' Retorna ', conditionUuid: concepts.improved, concepts };

function mockReferral(obs: Array<unknown>) {
  vi.mocked(openmrsFetch).mockResolvedValue({ data: { patient: { uuid: 'patient-uuid' }, obs } } as never);
}

function posted() {
  return vi
    .mocked(openmrsFetch)
    .mock.calls.filter(([, options]) => options?.method === 'POST')
    .map(([url, options]) => ({ url, body: options?.body as Record<string, unknown> }));
}

beforeEach(() => vi.mocked(openmrsFetch).mockReset());

it('assigns to each referral its own patient and observations', () => {
  const [pending, answered] = mapReferrals(bundle, concepts);

  expect(pending).toMatchObject({
    uuid: 'referral-pending',
    patientName: 'Paciente Pendiente',
    patientIdentifier: '00000001',
    destination: 'Hospital Regional',
    destinationCode: '00000003',
    specialty: 'Neurocirugía',
    type: 'Urgencia',
    counterReferralResponse: null,
  });
  expect(answered).toMatchObject({
    patientName: 'Paciente Respondido',
    destination: 'Hospital de Yurimaguas',
    destinationCode: null,
    counterReferralResponse: 'Retorna para seguimiento',
    counterReferralCondition: 'Mejorado',
  });
});

it('saves the condition and then the response without posting to the encounter', async () => {
  mockReferral([]);
  await saveCounterReferral(answer);

  expect(posted().map(({ url }) => url)).toEqual([
    expect.stringMatching(/\/obs$/),
    expect.stringMatching(/\/obs$/),
  ]);
  expect(posted().map(({ body }) => body)).toEqual([
    expect.objectContaining({
      concept: concepts.counterReferralCondition,
      encounter: 'referral-uuid',
      person: 'patient-uuid',
      value: concepts.improved,
    }),
    expect.objectContaining({ concept: concepts.counterReferralResponse, value: 'Retorna' }),
  ]);
});

it('completes a half-saved answer instead of duplicating the condition', async () => {
  mockReferral([{ uuid: 'condition-obs', voided: false, concept: { uuid: concepts.counterReferralCondition } }]);
  await saveCounterReferral(answer);

  expect(posted()[0]).toEqual({
    url: expect.stringMatching(/\/obs\/condition-obs$/),
    body: { value: concepts.improved },
  });
  expect(posted()).toHaveLength(2);
});

it('does not overwrite an answer recorded by someone else', async () => {
  mockReferral([{ uuid: 'response-obs', voided: false, concept: { uuid: concepts.counterReferralResponse } }]);

  await expect(saveCounterReferral(answer)).rejects.toBeInstanceOf(CounterReferralExistsError);
  expect(posted()).toHaveLength(0);
});
