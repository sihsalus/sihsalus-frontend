import { type CarbonIconType } from '@carbon/react/icons';
import { ConfigurableLink } from '@openmrs/esm-framework';
import classNames from 'classnames';
import { useTranslation } from 'react-i18next';
import { BrowserRouter, useLocation } from 'react-router-dom';

interface LeftPanelLinkConfig {
  icon: CarbonIconType;
  path: string;
  title: string;
}

function LeftPanelLink({ icon: Icon, path, title }: LeftPanelLinkConfig) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const basePath = `${globalThis.spaBase}/staff-scheduling`;
  const isActive = pathname.replace(basePath, '').split('/').filter(Boolean).join('/') === path;

  return (
    <ConfigurableLink
      aria-current={isActive ? 'page' : undefined}
      className={classNames('cds--side-nav__link', { 'active-left-nav-link': isActive })}
      to={[basePath, path].filter(Boolean).join('/')}
    >
      <span className="sihsalus-side-nav__item">
        <Icon aria-hidden="true" className="sihsalus-side-nav__icon" size={20} />
        <span className="sihsalus-side-nav__text">{t(title, title)}</span>
      </span>
    </ConfigurableLink>
  );
}

export const createLeftPanelLink = (config: LeftPanelLinkConfig) => () => (
  <BrowserRouter>
    <LeftPanelLink {...config} />
  </BrowserRouter>
);
