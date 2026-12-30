import { Launch, Link } from '@carbon/react/icons';
import { MaybeIcon, useConfig, useConnectivity } from '@openmrs/esm-framework';
import React from 'react';
import { useTranslation } from 'react-i18next';

import { type HomeConfig } from '../config-schema';
import styles from './reference-links.scss';

/**
 * Third-party reference sites, kept deliberately out of the action grid above.
 * Those cards navigate inside SIH Salus; a clinician has to be able to tell at
 * a glance when a click leaves the record system, so these are rendered as
 * small external links with their own heading and a launch affordance.
 *
 * The section hides itself while the browser is offline. On the river posts
 * that is the normal state, and a wall of links that cannot resolve is worse
 * than no links at all.
 */
const ReferenceLinks: React.FC = () => {
  const { t } = useTranslation();
  const { clinicalReferenceLinks } = useConfig<HomeConfig>();
  const isOnline = useConnectivity();

  if (!isOnline || !clinicalReferenceLinks?.length) {
    return null;
  }

  return (
    <section className={styles.referenceLinks} aria-labelledby="sihsalus-reference-links-heading">
      <div className={styles.header}>
        <h2 className={styles.heading} id="sihsalus-reference-links-heading">
          {t('clinicalReferenceLinks', 'Enlaces de referencia')}
        </h2>
        <p className={styles.caption}>
          {t('clinicalReferenceLinksCaption', 'Sitios externos a SIH Salus. Se abren en otra pestaña.')}
        </p>
      </div>
      <ul className={styles.linkList}>
        {clinicalReferenceLinks.map(({ description, icon, label, url }) => (
          <li className={styles.linkItem} key={url}>
            {/* noreferrer keeps the SIH Salus URL, which carries the patient
                UUID on some routes, out of the third party's referer log. */}
            <a className={styles.link} href={url} rel="noopener noreferrer external" target="_blank">
              <span className={styles.topicIcon} aria-hidden="true">
                <MaybeIcon fallback={<Link size={20} />} icon={icon} size={20} />
              </span>
              <span className={styles.linkText}>
                <strong className={styles.linkLabel}>{label}</strong>
                <span className={styles.linkDescription}>
                  {description}
                  <Launch aria-hidden="true" className={styles.launchIcon} size={16} />
                </span>
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
};

export default ReferenceLinks;
