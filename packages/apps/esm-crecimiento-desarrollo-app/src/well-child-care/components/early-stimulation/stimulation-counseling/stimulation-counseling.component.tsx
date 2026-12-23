import { userHasAccess, useSession } from '@openmrs/esm-framework';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { growthDevelopmentWritePrivileges } from '../../../../constants';
import { useCREDFormLauncher } from '../../../../hooks/useCREDFormLauncher';
import { useStimulationCounseling } from '../../../../hooks/useStimulationCounseling';
import { SummaryCard } from '../../../../ui/summary-card.component';

interface StimulationCounselingProps {
  patientUuid: string;
}

const StimulationCounseling: React.FC<StimulationCounselingProps> = ({ patientUuid }) => {
  const { t } = useTranslation('@sihsalus/esm-cred-app');
  const session = useSession();
  const { totalSessions, lastCounselingDate, lastTopic, isLoading, error } = useStimulationCounseling(patientUuid);
  const { launchForm, isLoading: isFormLoading } = useCREDFormLauncher('stimulationCounselingForm');

  return (
    <SummaryCard
      title={t('esCounselingTitle', 'Consejería a padres')}
      isLoading={isLoading}
      error={error}
      canAdd={userHasAccess(growthDevelopmentWritePrivileges, session?.user)}
      onAdd={() => launchForm()}
      isAddDisabled={isFormLoading}
      rows={[
        { id: 'sessions', label: t('esCounselingSessions', 'Sesiones de consejería'), value: totalSessions },
        { id: 'topic', label: t('esLastCounselingTopic', 'Último tema'), value: lastTopic },
        { id: 'date', label: t('lastSession', 'Última sesión'), value: lastCounselingDate },
      ]}
    />
  );
};

export default StimulationCounseling;
