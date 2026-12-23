import { render, screen } from '@testing-library/react';
import ImagingServiceDashboardLink from './dashboard-link.component';

describe('ImagingServiceDashboardLink', () => {
  afterEach(() => window.history.pushState({}, '', '/'));

  it.each([
    ['home/imaging', true],
    ['home/laboratory', false],
  ])('knows whether %s is its page', (page, isActive) => {
    window.history.pushState({}, '', `${window.getOpenmrsSpaBase()}${page}`);
    render(<ImagingServiceDashboardLink />);

    const link = screen.getByRole('link', { name: /Medical Imaging/ });
    expect(link).toHaveAttribute('href', `${window.getOpenmrsSpaBase()}home/imaging`);
    expect(link.classList.contains('active-left-nav-link')).toBe(isActive);
  });
});
