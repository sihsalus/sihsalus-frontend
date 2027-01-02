import { cleanup, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import LegacyAdminPageLink from './dashboard/legacy-admin-page-link.component';
import RootComponent from './root.component';
import SystemAdminAppMenuItem from './system-admin-app-menu-item.component';
import SystemAdminAppMenuLink from './system-admin-app-menu-link.component';

const { navigate, showSnackbar, grants } = vi.hoisted(() => ({
  navigate: vi.fn(),
  showSnackbar: vi.fn(),
  grants: new Set<string>(),
}));

vi.mock('@openmrs/esm-framework', () => ({
  navigate,
  showSnackbar,
  UserHasAccess: ({
    privilege,
    children,
    fallback,
  }: {
    privilege: string;
    children: ReactNode;
    fallback: ReactNode;
  }) => (grants.has(privilege) ? children : fallback),
  ExtensionSlot: ({ name }: { name: string }) => <div data-testid={name} />,
  ConfigurableLink: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
  ArrowRightIcon: () => null,
}));

describe('system administration entry points', () => {
  const originalPath = location.href;

  beforeEach(() => {
    vi.stubGlobal('getOpenmrsSpaBase', () => '/spa/');
    history.replaceState(null, '', '/spa/system-administration');
    grants.clear();
  });

  afterEach(() => {
    cleanup();
    history.replaceState(null, '', originalPath);
    vi.unstubAllGlobals();
  });

  it('renders the dashboard and both extension slots for an administrator', () => {
    grants.add('app:administracionSistema');
    render(<RootComponent />);

    expect(screen.getByRole('heading', { name: 'System Administration' })).toBeInTheDocument();
    expect(screen.getByTestId('breadcrumbs-slot')).toBeInTheDocument();
    expect(screen.getByTestId('system-admin-page-card-link-slot')).toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
  });

  it.each([
    { reason: 'no privileges', granted: [] },
    { reason: 'an unrelated privilege', granted: ['app:home.fua'] },
  ])('redirects callers with $reason', ({ granted }) => {
    for (const privilege of granted) grants.add(privilege);
    render(<RootComponent />);

    expect(screen.queryByRole('heading')).toBeNull();
    expect(screen.queryByTestId('system-admin-page-card-link-slot')).toBeNull();
    expect(navigate).toHaveBeenCalledExactlyOnceWith({ to: '/spa/home' });
    expect(showSnackbar).toHaveBeenCalledTimes(1);
  });

  it('targets the same SPA route from both menu entries', () => {
    render(
      <>
        <SystemAdminAppMenuLink />
        <SystemAdminAppMenuItem />
      </>,
    );
    expect(screen.getByRole('link', { name: 'System Administration' })).toHaveAttribute(
      'href',
      '/spa/system-administration',
    );
    expect(screen.getByRole('link', { name: 'Administración' })).toHaveAttribute('href', '/spa/system-administration');
  });

  it('keeps the legacy card separate from the SPA administration route', () => {
    render(<LegacyAdminPageLink />);
    expect(screen.getByRole('link', { name: /Legacy Admin/ })).toHaveAttribute('href', '/openmrs/admin/index.htm');
  });
});
