import { Button, Layer, OverflowMenu } from '@carbon/react';
import { Launch } from '@carbon/react/icons';
import { isDesktop, useLayoutType } from '@openmrs/esm-framework';
import React, { type ReactNode, useId } from 'react';
import { useTranslation } from 'react-i18next';
import type { OrthancConfiguration } from '../../types';
import { buildOhifViewerUrl, buildOrthancStudyUrl } from '../utils/help';
import { useImagingAccess } from '../utils/use-imaging-access';
import styles from './imaging-table.scss';

interface RowButtonProps {
  children: string;
  /** Completes the accessible name, because every row repeats the visible text. */
  name: string;
  renderIcon: React.ElementType;
  disabled?: boolean;
  href?: string;
  onClick?: () => void;
}

export const RowButton: React.FC<RowButtonProps> = ({ children, name, href, ...props }) => {
  const size = isDesktop(useLayoutType()) ? 'sm' : 'lg';

  return (
    <Button
      {...props}
      aria-label={`${children}: ${name}`}
      className={styles.rowButton}
      kind="ghost"
      size={size}
      {...(href ? { href, rel: 'noopener noreferrer', target: '_blank' } : {})}
    >
      <span className={styles.rowButtonText}>{children}</span>
    </Button>
  );
};

interface ViewImagesLinkProps {
  name: string;
  orthancConfiguration: OrthancConfiguration;
  studyInstanceUID: string;
  seriesInstanceUID?: string;
}

/** Opens the images in the SIHSALUS viewer or, when it does not read their server, in that Orthanc. */
export const ViewImagesLink: React.FC<ViewImagesLinkProps> = ({
  name,
  orthancConfiguration,
  studyInstanceUID,
  seriesInstanceUID,
}) => {
  const { t } = useTranslation();
  const { isOnline } = useImagingAccess();
  const viewerUrl = buildOhifViewerUrl(
    [
      { code: 'StudyInstanceUIDs', value: studyInstanceUID },
      ...(seriesInstanceUID ? [{ code: 'SeriesInstanceUIDs', value: seriesInstanceUID }] : []),
    ],
    orthancConfiguration,
  );
  const url = viewerUrl || buildOrthancStudyUrl(orthancConfiguration, studyInstanceUID);

  if (!url) {
    return <span className={styles.unavailable}>{t('viewerUnavailable', 'No viewer for this server')}</span>;
  }

  return (
    <RowButton disabled={!isOnline} href={url} name={name} renderIcon={Launch}>
      {viewerUrl ? t('viewImages', 'View images') : t('orthancExplorer2', 'Open in Orthanc')}
    </RowButton>
  );
};

interface RowMenuProps {
  /** `OverflowMenuItem` elements; the menu disappears when none applies. */
  children: ReactNode;
  name: string;
}

export const RowMenu: React.FC<RowMenuProps> = ({ children, name }) => {
  const { t } = useTranslation();
  const size = isDesktop(useLayoutType()) ? 'sm' : 'lg';
  const items = React.Children.toArray(children).filter(React.isValidElement);
  const labelId = useId();
  const label = t('moreOptionsFor', 'More options: {{name}}', { name, interpolation: { escapeValue: false } });

  if (!items.length) return null;

  return (
    <Layer>
      {/* The tooltip stays short and above the button, so that it does not cover the row's main action. */}
      <span hidden id={labelId}>
        {label}
      </span>
      <OverflowMenu
        align="top-end"
        aria-label={label}
        aria-labelledby={labelId}
        flipped
        iconDescription={t('moreOptions', 'More options')}
        size={size}
      >
        {items}
      </OverflowMenu>
    </Layer>
  );
};
