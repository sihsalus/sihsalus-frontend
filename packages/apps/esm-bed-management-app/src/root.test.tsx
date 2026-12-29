import { screen } from '@testing-library/react';
import { renderWithSwr } from 'test-utils';
import { startBedServer } from '../test-utils/bed-server';
import { bedManagementSidebarIcons, createLeftPanelLink } from './left-panel-link.component';
import Root from './root.component';

const goTo = (page: string) => window.history.replaceState(null, '', `/openmrs/spa/bed-management${page}`);

const links = [
  { icon: bedManagementSidebarIcons.summary, name: 'bed-management', title: 'Summary' },
  { icon: bedManagementSidebarIcons.beds, name: 'bed-administration', title: 'Beds' },
].map((config) => ({ Link: createLeftPanelLink(config), title: config.title }));

describe('Bed management', () => {
  afterEach(() => window.history.replaceState(null, '', '/'));

  it('opens with the summary of the wards', async () => {
    startBedServer();
    goTo('');
    renderWithSwr(<Root />);

    expect(screen.getByRole('heading', { name: 'Bed management' })).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Men' })).toHaveAttribute(
      'href',
      '/openmrs/spa/bed-management/bed-administration?ward=men',
    );
  });

  it('still understands the old address of a ward', async () => {
    startBedServer();
    goTo('/location/women');
    renderWithSwr(<Root />);

    expect(await screen.findByRole('button', { name: 'W-01' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Ward' })).toHaveValue('women');
    expect(screen.queryByRole('button', { name: 'M-01' })).not.toBeInTheDocument();
  });

  it.each([
    ['', 'Summary'],
    ['/', 'Summary'],
    ['/bed-administration?ward=men', 'Beds'],
  ])('marks in the menu the page of the address "%s"', (page, current) => {
    goTo(page);
    for (const { Link, title } of links) {
      const { unmount } = renderWithSwr(<Link />);
      const link = screen.getByRole('link', { name: title });
      expect(link.getAttribute('aria-current')).toBe(title === current ? 'page' : null);
      expect(link).not.toHaveClass('false');
      unmount();
    }
  });
});
