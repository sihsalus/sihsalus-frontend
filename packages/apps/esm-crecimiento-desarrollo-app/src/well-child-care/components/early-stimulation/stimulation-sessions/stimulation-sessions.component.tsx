import { userHasAccess, useSession } from '@openmrs/esm-framework';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { growthDevelopmentWritePrivileges } from '../../../../constants';
import { useCREDFormLauncher } from '../../../../hooks/useCREDFormLauncher';
import { useStimulationSessions } from '../../../../hooks/useStimulationSessions';
import { SummaryCard } from '../../../../ui/summary-card.component';

interface StimulationSessionsProps {
  patientUuid: string;
}

const StimulationSessions: React.FC<StimulationSessionsProps> = ({ patientUuid }) => {
  const { t } = useTranslation('@sihsalus/esm-cred-app');
  const session = useSession();
  const { totalSessions, lastSessionDate, lastActivities, isLoading, error } = useStimulationSessions(patientUuid);
  const { launchForm, isLoading: isFormLoading } = useCREDFormLauncher('stimulationSessionForm');

  return (
    <SummaryCard
      title={t('esSessionsTitle', 'Sesiones de estimulación')}
      isLoading={isLoading}
      error={error}
      canAdd={userHasAccess(growthDevelopmentWritePrivileges, session?.user)}
      onAdd={() => launchForm()}
      isAddDisabled={isFormLoading}
      rows={[
        { id: 'sessions', label: t('esSessionsCompleted', 'Sesiones realizadas'), value: totalSessions },
        { id: 'activities', label: t('esLastActivities', 'Últimas actividades'), value: lastActivities },
        { id: 'date', label: t('lastSession', 'Última sesión'), value: lastSessionDate },
      ]}
    />
  );
};

export default StimulationSessions;
