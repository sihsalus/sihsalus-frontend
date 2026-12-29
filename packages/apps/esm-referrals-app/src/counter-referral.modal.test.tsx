import { useConfig } from '@openmrs/esm-framework';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { PropsWithChildren } from 'react';

import CounterReferralModal from './counter-referral.modal';
import { saveCounterReferral } from './referrals.resource';
import { config } from './test-data';

vi.mock('@sihsalus/esm-rbac', () => ({ RequirePrivilege: ({ children }: PropsWithChildren) => children }));
vi.mock('./referrals.resource', () => ({
  CounterReferralExistsError: class extends Error {},
  saveCounterReferral: vi.fn(),
}));

const closeModal = vi.fn();
const onSaved = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(useConfig).mockReturnValue(config);
});

async function fillIn() {
  const user = userEvent.setup();
  render(<CounterReferralModal closeModal={closeModal} encounterUuid="referral-uuid" onSaved={onSaved} />);
  expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  await user.type(screen.getByLabelText(/response from the destination/i), 'Retorna');
  await user.selectOptions(screen.getByLabelText(/condition of the patient/i), config.concepts.improved);
  await user.click(screen.getByRole('button', { name: 'Save' }));
}

it('requires both answers, saves them and refreshes the list', async () => {
  vi.mocked(saveCounterReferral).mockResolvedValue(undefined);
  await fillIn();

  expect(saveCounterReferral).toHaveBeenCalledWith(
    expect.objectContaining({
      encounterUuid: 'referral-uuid',
      response: 'Retorna',
      conditionUuid: config.concepts.improved,
    }),
  );
  expect(onSaved).toHaveBeenCalledOnce();
  expect(closeModal).toHaveBeenCalledOnce();
});

it('keeps what was written when saving fails', async () => {
  vi.mocked(saveCounterReferral).mockRejectedValue(new Error('Synthetic failure'));
  await fillIn();

  expect(closeModal).not.toHaveBeenCalled();
  expect(onSaved).not.toHaveBeenCalled();
  expect(screen.getByDisplayValue('Retorna')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
});
