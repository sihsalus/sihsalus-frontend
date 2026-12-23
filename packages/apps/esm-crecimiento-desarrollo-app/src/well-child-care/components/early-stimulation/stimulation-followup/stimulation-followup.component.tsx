import { Tag } from '@carbon/react';
import { userHasAccess, useSession } from '@openmrs/esm-framework';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { growthDevelopmentWritePrivileges } from '../../../../constants';
import { useCREDFormLauncher } from '../../../../hooks/useCREDFormLauncher';
import { useStimulationFollowup } from '../../../../hooks/useStimulationFollowup';
import { SummaryCard } from '../../../../ui/summary-card.component';

interface StimulationFollowupProps {
  patientUuid: string;
}

const StimulationFollowup: React.FC<StimulationFollowupProps> = ({ patientUuid }) => {
  const { t } = useTranslation('@sihsalus/esm-cred-app');
  const session = useSession();
  const { lastEvaluationResult, lastEvaluationDate, hasStimulationLack, isLoading, error } =
    useStimulationFollowup(patientUuid);
  const { launchForm, isLoading: isFormLoading } = useCREDFormLauncher('stimulationFollowupForm');

  return (
    <SummaryCard
      title={t('esFollowUpTitle', 'Seguimiento del desarrollo')}
      isLoading={isLoading}
      error={error}
      status={
        hasStimulationLack && (
          <Tag type="red" size="sm">
            {t('esRisk', 'Riesgo')}
          </Tag>
        )
      }
      canAdd={userHasAccess(growthDevelopmentWritePrivileges, session?.user)}
      onAdd={() => launchForm()}
      isAddDisabled={isFormLoading}
      rows={[
        { id: 'result', label: t('esLastEvaluation', 'Última evaluación'), value: lastEvaluationResult },
        { id: 'date', label: t('lastDate', 'Fecha'), value: lastEvaluationDate },
      ]}
    />
  );
};

export default StimulationFollowup;
