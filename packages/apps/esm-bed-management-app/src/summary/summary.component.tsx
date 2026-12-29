import { IconButton, SkeletonText } from '@carbon/react';
import { Renew } from '@carbon/react/icons';
import { ErrorState, getCoreTranslation, isDesktop, useLayoutType } from '@openmrs/esm-framework';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { availableStatus, occupiedStatus } from '../bed-administration/bed-status.component';
import { type Bed, useRefreshBeds, useWards, type Ward } from '../beds.resource';
import styles from './summary.scss';

const countBeds = (beds: Array<Bed>, wanted: string) => beds.filter(({ status }) => status === wanted).length;

/** How many beds of a ward are free, with the way to all of them. */
const WardCard: React.FC<{ ward: Ward }> = ({ ward: { beds, name, uuid } }) => {
  const { t } = useTranslation();
  const available = countBeds(beds, availableStatus);
  const occupied = countBeds(beds, occupiedStatus);
  const cleaning = countBeds(beds, 'CLEANING');
  const maintenance = countBeds(beds, 'MAINTENANCE');
  const isolation = countBeds(beds, 'ISOLATION');
  const others = [
    occupied && t('occupiedCount', '{{count}} occupied', { count: occupied }),
    cleaning && t('cleaningCount', '{{number}} in cleaning', { number: cleaning }),
    maintenance && t('maintenanceCount', '{{number}} in maintenance', { number: maintenance }),
    isolation && t('isolationCount', '{{number}} in isolation', { number: isolation }),
  ].filter(Boolean);

  return (
    <li className={styles.ward}>
      <h3>
        <Link to={`/bed-administration?ward=${uuid}`}>{name}</Link>
      </h3>
      {beds.length ? (
        <>
          <p>
            <strong className={styles.available}>{available}</strong>{' '}
            {t('availableOf', 'available of {{total}}', { count: available, total: beds.length })}
          </p>
          {others.length ? (
            <ul className={styles.others}>
              {others.map((text) => (
                <li key={text}>{text}</li>
              ))}
            </ul>
          ) : null}
        </>
      ) : (
        <p>{t('wardWithoutBeds', 'Without beds')}</p>
      )}
    </li>
  );
};

/** The free beds of the hospital, ward by ward. */
const Summary: React.FC = () => {
  const { t } = useTranslation();
  const { data: wards, error } = useWards();
  const refresh = useRefreshBeds();
  const size = isDesktop(useLayoutType()) ? 'md' : 'lg';
  const beds = wards?.flatMap((ward) => ward.beds) ?? [];
  const title = t('summary', 'Summary');

  if (error) {
    return (
      <div className={styles.page}>
        <ErrorState error={error} headerTitle={title} />
      </div>
    );
  }

  return (
    <section aria-label={title} className={styles.page}>
      <div className={styles.header}>
        <div className={styles.heading}>
          <h2>{title}</h2>
          {beds.length ? (
            <p>
              {t('bedsAvailable', '{{available}} of {{count}} beds available', {
                available: countBeds(beds, availableStatus),
                count: beds.length,
              })}
            </p>
          ) : null}
        </div>
        <IconButton kind="ghost" label={getCoreTranslation('refresh')} onClick={refresh} size={size}>
          <Renew />
        </IconButton>
      </div>
      {wards ? null : <SkeletonText lineCount={4} paragraph />}
      {wards?.length === 0 ? (
        <p>{t('noWards', 'There are no wards for inpatients. Ask the system administrator to set them up.')}</p>
      ) : (
        <ul className={styles.wards}>
          {wards?.map((ward) => (
            <WardCard key={ward.uuid} ward={ward} />
          ))}
        </ul>
      )}
    </section>
  );
};

export default Summary;
