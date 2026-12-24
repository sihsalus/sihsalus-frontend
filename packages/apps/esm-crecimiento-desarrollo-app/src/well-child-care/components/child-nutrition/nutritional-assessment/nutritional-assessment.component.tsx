import { userHasAccess, useSession } from '@openmrs/esm-framework';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { growthDevelopmentWritePrivileges } from '../../../../constants';
import { useCREDFormLauncher } from '../../../../hooks/useCREDFormLauncher';
import { useNutritionalAssessment } from '../../../../hooks/useNutritionalAssessment';
import { SummaryCard } from '../../../../ui/summary-card.component';

interface NutritionalAssessmentProps {
  patientUuid: string;
}

const NutritionalAssessment: React.FC<NutritionalAssessmentProps> = ({ patientUuid }) => {
  const { t } = useTranslation('@sihsalus/esm-cred-app');
  const session = useSession();
  const { nutritionClassification, weight, height, lastMeasurementDate, isLoading, error } =
    useNutritionalAssessment(patientUuid);
  const { launchForm, isLoading: isFormLoading } = useCREDFormLauncher('nutritionalAssessmentForm');

  return (
    <SummaryCard
      title={t('cnAssessmentTitle', 'Estado nutricional')}
      isLoading={isLoading}
      error={error}
      canAdd={userHasAccess(growthDevelopmentWritePrivileges, session?.user)}
      onAdd={() => launchForm()}
      isAddDisabled={isFormLoading}
      rows={[
        {
          id: 'classification',
          label: t('cnNutritionClassification', 'Clasificación nutricional'),
          value: nutritionClassification,
        },
        { id: 'weight', label: t('cnWeight', 'Peso'), value: weight && `${weight} kg` },
        { id: 'height', label: t('cnHeight', 'Talla'), value: height && `${height} cm` },
        { id: 'date', label: t('cnLastMeasurement', 'Última medición'), value: lastMeasurementDate },
      ]}
    />
  );
};

export default NutritionalAssessment;
