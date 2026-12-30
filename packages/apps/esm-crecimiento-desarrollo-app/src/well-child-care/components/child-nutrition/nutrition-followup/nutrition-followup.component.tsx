import { userHasAccess, useSession } from '@openmrs/esm-framework';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { growthDevelopmentWritePrivileges } from '../../../../constants';
import { useCREDFormLauncher } from '../../../../hooks/useCREDFormLauncher';
import { useNutritionFollowup } from '../../../../hooks/useNutritionFollowup';
import { SummaryCard } from '../../../../ui/summary-card.component';

interface NutritionFollowupProps {
  patientUuid: string;
}

const NutritionFollowup: React.FC<NutritionFollowupProps> = ({ patientUuid }) => {
  const { t } = useTranslation('@sihsalus/esm-cred-app');
  const session = useSession();
  const { nutritionClassification, evolution, referral, lastFollowupDate, isLoading, error } =
    useNutritionFollowup(patientUuid);
  const { launchForm, isLoading: isFormLoading } = useCREDFormLauncher('nutritionFollowupForm');

  return (
    <SummaryCard
      title={t('cnFollowUpTitle', 'Seguimiento nutricional')}
      isLoading={isLoading}
      error={error}
      canAdd={userHasAccess(growthDevelopmentWritePrivileges, session?.user)}
      onAdd={() => launchForm()}
      isAddDisabled={isFormLoading}
      rows={[
        {
          id: 'classification',
          label: t('cnClassification', 'Clasificación nutricional'),
          value: nutritionClassification,
        },
        { id: 'evolution', label: t('cnRecordedEvolution', 'Evolución registrada'), value: evolution },
        { id: 'referral', label: t('cnRecordedReferral', 'Requiere referencia (registrado)'), value: referral },
        { id: 'date', label: t('cnLastFollowup', 'Último seguimiento'), value: lastFollowupDate },
      ]}
    />
  );
};

export default NutritionFollowup;
