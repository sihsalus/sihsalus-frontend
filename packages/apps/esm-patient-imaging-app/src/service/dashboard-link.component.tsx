import { ConfigurableLink, UserXrayIcon } from '@openmrs/esm-framework';
import classNames from 'classnames';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { BrowserRouter, useLocation } from 'react-router-dom';

const to = () => `${window.getOpenmrsSpaBase()}home/imaging`;

const ImagingServiceLink: React.FC = () => {
  const { t } = useTranslation();
  const { pathname } = useLocation();

  return (
    <ConfigurableLink
      className={classNames('cds--side-nav__link', { 'active-left-nav-link': pathname.startsWith(to()) })}
      to={to()}
    >
      <span className="sihsalus-side-nav__item">
        <UserXrayIcon className="sihsalus-side-nav__icon" size={20} />
        <span className="sihsalus-side-nav__text">{t('Medical Imaging', 'Medical Imaging')}</span>
      </span>
    </ConfigurableLink>
  );
};

const ImagingServiceDashboardLink: React.FC = () => (
  <BrowserRouter>
    <ImagingServiceLink />
  </BrowserRouter>
);

export default ImagingServiceDashboardLink;
