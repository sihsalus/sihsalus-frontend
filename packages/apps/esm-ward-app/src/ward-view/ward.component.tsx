import { useAppContext, useFeatureFlag } from '@openmrs/esm-framework';
import { InlineNotice } from '@openmrs/esm-patient-common-lib';
import { type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import EmptyBedSkeleton from '../beds/empty-bed-skeleton.component';
import { type WardViewContext } from '../types';
import styles from './ward-view.scss';

interface WardProps {
  wardBeds: ReactNode;
  wardUnassignedPatients: ReactNode;
}

const skeletons = ['a', 'b', 'c', 'd', 'e', 'f'];

/** Who is on the ward: first those who still have no bed, and then each bed with whoever is in it. */
const Ward: React.FC<WardProps> = ({ wardBeds, wardUnassignedPatients }) => {
  const { t } = useTranslation();
  const isBedManagementModuleInstalled = useFeatureFlag('bedmanagement-module');
  const { wardPatientGroupDetails } = useAppContext<WardViewContext>('ward-view-context') ?? {};

  if (!wardPatientGroupDetails || wardPatientGroupDetails.isLoading) {
    return (
      <ul aria-busy="true" className={styles.cards}>
        {skeletons.map((name) => (
          <EmptyBedSkeleton key={name} />
        ))}
      </ul>
    );
  }

  const { areBedsKnown, arePatientsKnown, bedLayouts, wardUnassignedPatientsList } = wardPatientGroupDetails;

  return (
    <>
      {isBedManagementModuleInstalled && areBedsKnown && !bedLayouts.length ? (
        <InlineNotice
          subtitle={t('noBedsConfiguredHelp', 'Beds are added in Bed management.')}
          title={t('noBedsConfigured', 'No beds configured for this location')}
        />
      ) : null}
      {bedLayouts.length || wardUnassignedPatientsList.length ? (
        <ul className={styles.cards}>
          {wardUnassignedPatients}
          {wardBeds}
        </ul>
      ) : arePatientsKnown ? (
        <p className={styles.nobody}>{t('noPatientsOnWard', 'There are no patients on this ward')}</p>
      ) : null}
    </>
  );
};

export default Ward;
