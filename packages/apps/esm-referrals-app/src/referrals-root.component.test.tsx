import { openmrsFetch, showModal, useConfig } from '@openmrs/esm-framework';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { PropsWithChildren, ReactNode } from 'react';
import { SWRConfig } from 'swr';

import { counterReferralPrivilege, outpatientChartPrivilege, referPrivilege } from './constants';
import ReferralsRoot from './referrals-root.component';
import { bundle, config } from './test-data';

vi.mock('@openmrs/esm-framework', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@openmrs/esm-framework')>()),
  Assessment1Pictogram: () => null,
}));

vi.mock('@sihsalus/esm-rbac', () => ({
  modulePrivileges: { referrals: 'app:referencias' },
  RequireModulePrivilege: ({ children }: PropsWithChildren) => children,
  RequirePrivilege: ({
    children,
    fallback,
    privilege,
  }: PropsWithChildren<{ fallback?: ReactNode; privilege: string }>) =>
    granted.has(privilege) ? children : (fallback ?? null),
}));

const granted = new Set<string>();

function renderReferrals() {
  return render(
    <SWRConfig value={{ provider: () => new Map(), shouldRetryOnError: false }}>
      <ReferralsRoot />
    </SWRConfig>,
  );
}

beforeEach(() => {
  granted.clear();
  for (const privilege of [counterReferralPrivilege, outpatientChartPrivilege, referPrivilege]) granted.add(privilege);
  vi.mocked(showModal).mockReset();
  vi.mocked(useConfig).mockReturnValue(config);
  vi.mocked(openmrsFetch).mockReset();
  vi.mocked(openmrsFetch).mockResolvedValue({ data: bundle } as never);
});

it('does not present a failed request as an empty referral list', async () => {
  vi.mocked(openmrsFetch).mockRejectedValue(new Error('Synthetic failure'));
  renderReferrals();

  expect(await screen.findAllByText(/error/i)).not.toHaveLength(0);
  expect(screen.queryByText(/no referrals to display/i)).not.toBeInTheDocument();
});

it('asks for referrals of every patient and starts with the ones awaiting an answer', async () => {
  renderReferrals();

  const link = await screen.findByRole('link', { name: 'Paciente Pendiente' });
  expect(link).toHaveAttribute(
    'href',
    expect.stringContaining('patient/patient-pending/chart/consulta-externa?tab=referral'),
  );
  expect(screen.queryByText('Paciente Respondido')).not.toBeInTheDocument();

  const url = new URL(vi.mocked(openmrsFetch).mock.calls[0][0] as string, 'http://localhost');
  expect(url.pathname).toMatch(/\/Encounter$/);
  expect(url.searchParams.get('type')).toBe(config.referralEncounterTypeUuid);
  expect(url.searchParams.get('date')).toMatch(/^ge\d{4}-\d{2}-\d{2}$/);
  expect(url.searchParams.has('patient')).toBe(false);
});

it('opens the counter-referral form for the selected referral', async () => {
  const user = userEvent.setup();
  renderReferrals();

  await user.click(await screen.findByRole('button', { name: 'Record counter-referral' }));
  expect(showModal).toHaveBeenCalledWith(
    'counter-referral-modal',
    expect.objectContaining({ encounterUuid: 'referral-pending', patientName: 'Paciente Pendiente' }),
  );
});

it('shows the recorded answer and finds patients ignoring accents', async () => {
  const user = userEvent.setup();
  renderReferrals();
  await screen.findByText('Paciente Pendiente');

  await user.click(screen.getByRole('tab', { name: 'Answered' }));
  const table = screen.getByRole('table');
  expect(within(table).getByText('Retorna para seguimiento')).toBeInTheDocument();
  expect(within(table).getByText('Mejorado')).toBeInTheDocument();

  await user.click(screen.getByRole('tab', { name: 'All' }));
  await user.type(screen.getByRole('searchbox'), 'yurimaguas');
  expect(screen.getByText('Paciente Respondido')).toBeInTheDocument();
  expect(screen.queryByText('Paciente Pendiente')).not.toBeInTheDocument();

  await user.type(screen.getByRole('searchbox'), ' nobody');
  expect(screen.getByText('No referral matches the search')).toBeInTheDocument();
  expect(screen.queryByText('There are no referrals to display')).not.toBeInTheDocument();
});

it('warns when the server has more referrals than the ones shown', async () => {
  vi.mocked(openmrsFetch).mockResolvedValue({
    data: { ...bundle, link: [{ relation: 'next', url: 'next-page' }] },
  } as never);
  renderReferrals();

  expect(await screen.findByText(/most recent referrals are shown/i)).toBeInTheDocument();
});

it('lets the referral unit register counter-referrals without referring or opening the chart', async () => {
  granted.delete(outpatientChartPrivilege);
  granted.delete(referPrivilege);
  renderReferrals();

  expect(await screen.findByText('Paciente Pendiente')).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: 'Paciente Pendiente' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Refer patient' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Record counter-referral' })).toBeInTheDocument();
});
