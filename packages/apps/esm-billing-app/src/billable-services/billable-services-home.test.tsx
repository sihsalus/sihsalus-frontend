import { Receipt, Store } from '@carbon/react/icons';
import { screen } from '@testing-library/react';
import { renderWithSwr } from 'test-utils';
import { startBillingServer } from '../../test-utils/billing-server';
import BillableServicesHome from './billable-services-home.component';
import { createBillableServicesLeftPanelLink } from './billable-services-left-panel-link.component';

const goTo = (page: string) => window.history.replaceState(null, '', `${window.spaBase}/billable-services${page}`);

const links = [
  { icon: Receipt, path: '', title: 'Services' },
  { icon: Store, path: 'cash-point-config', title: 'Cash points' },
].map((config) => ({ Link: createBillableServicesLeftPanelLink(config), title: config.title }));

describe('BillableServicesHome', () => {
  afterEach(() => window.history.replaceState(null, '', '/'));

  it.each([
    ['', 'Services', 'Consultation'],
    ['/cash-point-config', 'Cash points', 'Main cash point'],
    ['/payment-modes-config', 'Payment methods', 'Card'],
  ])('shows in "%s" the list %s', async (page, title, name) => {
    startBillingServer();
    goTo(page);
    renderWithSwr(<BillableServicesHome />);

    expect(await screen.findByRole('button', { name })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Billable services' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: title })).toBeInTheDocument();
  });

  it.each([
    ['', 'Services'],
    ['/', 'Services'],
    ['/cash-point-config', 'Cash points'],
  ])('marks in the menu the page of the address "%s"', (page, current) => {
    goTo(page);
    for (const { Link, title } of links) {
      const { unmount } = renderWithSwr(<Link />);
      const link = screen.getByRole('link', { name: title });
      expect(link.getAttribute('aria-current')).toBe(title === current ? 'page' : null);
      unmount();
    }
  });
});
