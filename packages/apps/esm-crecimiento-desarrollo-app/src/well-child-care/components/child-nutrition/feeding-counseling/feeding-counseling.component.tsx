import { userHasAccess, useSession } from '@openmrs/esm-framework';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { growthDevelopmentWritePrivileges } from '../../../../constants';
import { useCREDFormLauncher } from '../../../../hooks/useCREDFormLauncher';
import { useFeedingAssessment } from '../../../../hooks/useFeedingAssessment';
import { SummaryCard } from '../../../../ui/summary-card.component';

interface FeedingCounselingProps {
  patientUuid: string;
}

const FeedingCounseling: React.FC<FeedingCounselingProps> = ({ patientUuid }) => {
  const { t } = useTranslation('@sihsalus/esm-cred-app');
  const session = useSession();
  const { feedingPractice, counseling, caregiverAgreements, lastAssessmentDate, isLoading, error } =
    useFeedingAssessment(patientUuid);
  const { launchForm, isLoading: isFormLoading } = useCREDFormLauncher('feedingCounselingForm');

  return (
    <SummaryCard
      title={t('cnCounselingTitle', 'Consejería alimentaria')}
      isLoading={isLoading}
      error={error}
      canAdd={userHasAccess(growthDevelopmentWritePrivileges, session?.user)}
      onAdd={() => launchForm()}
      isAddDisabled={isFormLoading}
      rows={[
        { id: 'practice', label: t('cnFeedingPractice', 'Práctica alimentaria revisada'), value: feedingPractice },
        { id: 'counseling', label: t('cnFeedingCounseling', 'Consejería brindada'), value: counseling },
        { id: 'agreements', label: t('cnCaregiverAgreements', 'Acuerdos con el cuidador'), value: caregiverAgreements },
        { id: 'date', label: t('lastSession', 'Última sesión'), value: lastAssessmentDate },
      ]}
    />
  );
};

export default FeedingCounseling;
