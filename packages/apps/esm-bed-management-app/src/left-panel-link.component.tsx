import { Category, Dashboard, HospitalBed, Tag } from '@carbon/react/icons';
import { ConfigurableLink } from '@openmrs/esm-framework';
import classNames from 'classnames';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { BrowserRouter, useLocation } from 'react-router-dom';

type SideNavIcon = React.ComponentType<{
  className?: string;
  size?: number | string;
}>;

export interface LinkConfig {
  name: string;
  title: string;
  icon: SideNavIcon;
}

function getOpenmrsSpaBase(): string {
  const value = (globalThis as { getOpenmrsSpaBase?: () => unknown }).getOpenmrsSpaBase?.();
  return typeof value === 'string' ? value : '';
}

function LinkExtension({ config: { icon: Icon, name, title } }: { config: LinkConfig }) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const isActive = pathname.split('/').filter(Boolean).at(-1) === name;

  return (
    <ConfigurableLink
      aria-current={isActive ? 'page' : undefined}
      className={classNames('cds--side-nav__link', { 'active-left-nav-link': isActive })}
      to={`${getOpenmrsSpaBase()}bed-management${name === 'bed-management' ? '' : `/${name}`}`}
    >
      <span className="sihsalus-side-nav__item">
        <Icon aria-hidden="true" className="sihsalus-side-nav__icon" size={20} />
        <span className="sihsalus-side-nav__text">{t(title, title)}</span>
      </span>
    </ConfigurableLink>
  );
}

export const createLeftPanelLink = (config: LinkConfig) => () => (
  <BrowserRouter>
    <LinkExtension config={config} />
  </BrowserRouter>
);

export const bedManagementSidebarIcons = {
  summary: Dashboard,
  beds: HospitalBed,
  bedTypes: Category,
  bedTags: Tag,
} as const;
