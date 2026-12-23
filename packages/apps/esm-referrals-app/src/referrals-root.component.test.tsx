import { openmrsFetch } from '@openmrs/esm-framework';
import { render, screen } from '@testing-library/react';
import type { PropsWithChildren } from 'react';
import { SWRConfig } from 'swr';

import ReferralsRoot from './referrals-root.component';

vi.mock('@openmrs/esm-framework', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@openmrs/esm-framework')>()),
  Assessment1Pictogram: () => null,
}));

vi.mock('@sihsalus/esm-rbac', () => ({
  modulePrivileges: { referrals: 'app:referencias' },
  RequireModulePrivilege: ({ children }: PropsWithChildren) => children,
}));

it('does not present a failed request as an empty referral list', async () => {
  vi.mocked(openmrsFetch).mockRejectedValue(
    Object.assign(new Error('Synthetic missing module'), { response: { status: 404 } }),
  );
  render(
    <SWRConfig value={{ provider: () => new Map(), shouldRetryOnError: false }}>
      <ReferralsRoot />
    </SWRConfig>,
  );

  expect(await screen.findAllByText(/error/i)).not.toHaveLength(0);
  expect(screen.queryByText(/no referrals to display/i)).not.toBeInTheDocument();
});
