import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithSwr } from 'test-utils';
import { readRows, startBillingServer } from '../test-utils/billing-server';
import Root from './root.component';

describe('Billing', () => {
  beforeEach(() => {
    window.history.replaceState({}, '', '/openmrs/spa/home/billing');
  });

  it('opens a bill from the list, which is as it was for whoever comes back', async () => {
    const user = userEvent.setup();
    startBillingServer();
    renderWithSwr(<Root />);

    expect(screen.getByRole('heading', { name: 'Billing' })).toBeInTheDocument();
    await user.type(screen.getByRole('searchbox'), 'rosa');
    await waitFor(() => expect(readRows()).toHaveLength(1));
    await user.click(screen.getByRole('link', { name: 'Rosa Quispe - Huanca' }));
    expect(await screen.findByRole('heading', { name: 'Bill 0002' })).toBeInTheDocument();
    // The name of a patient does not stay in the address.
    expect(window.location.pathname + window.location.search).toBe('/openmrs/spa/home/billing/patient/rosa/unpaid');

    await user.click(screen.getByRole('link', { name: 'All bills' }));
    expect(await screen.findByRole('searchbox')).toHaveValue('rosa');
    await waitFor(() => expect(readRows()).toHaveLength(1));
  });
});
