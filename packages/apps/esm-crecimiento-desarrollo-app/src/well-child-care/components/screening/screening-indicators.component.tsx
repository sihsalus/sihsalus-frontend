import { userHasAccess, useSession } from '@openmrs/esm-framework';
import { useLaunchWorkspaceRequiringVisit } from '@openmrs/esm-patient-common-lib';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { growthDevelopmentWritePrivileges } from '../../../constants';
import { useScreeningIndicators } from '../../../hooks/useScreeningIndicators';
import { SummaryCard } from '../../../ui/summary-card.component';

interface ScreeningIndicatorsProps {
  patientUuid: string;
}

const ScreeningIndicators: React.FC<ScreeningIndicatorsProps> = ({ patientUuid }) => {
  const { t } = useTranslation('@sihsalus/esm-cred-app');
  const session = useSession();
  const launchControl = useLaunchWorkspaceRequiringVisit<{ patientUuid: string }>(
    patientUuid,
    'wellchild-control-form',
  );
  const { screenings, isLoading, error } = useScreeningIndicators(patientUuid);

  return (
    <SummaryCard
      title={t('screeningIndicators', 'Historial de tamizajes')}
      isLoading={isLoading}
      error={error}
      canAdd={userHasAccess(growthDevelopmentWritePrivileges, session?.user)}
      onAdd={() => launchControl({ patientUuid })}
      rows={screenings.map(({ translationKey, name, date }) => ({
        id: translationKey,
        label: t(translationKey, name),
        value: date,
      }))}
    />
  );
};

export default ScreeningIndicators;
