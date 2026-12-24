import { userHasAccess, useSession } from '@openmrs/esm-framework';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { growthDevelopmentWritePrivileges } from '../../../constants';
import { useAnemiaScreening } from '../../../hooks/useAnemiaScreening';
import { useCREDFormLauncher } from '../../../hooks/useCREDFormLauncher';
import { RecordedResult } from '../../../ui/recorded-result.component';
import { SummaryCard } from '../../../ui/summary-card.component';

interface AnemiaScreeningProps {
  patientUuid: string;
}

const AnemiaScreening: React.FC<AnemiaScreeningProps> = ({ patientUuid }) => {
  const { t } = useTranslation('@sihsalus/esm-cred-app');
  const session = useSession();
  const { lastHb, classification, lastDate, nextDueDate, isLoading, error } = useAnemiaScreening(patientUuid);
  const { launchForm, isLoading: isFormLoading } = useCREDFormLauncher('anemiaScreeningForm');

  return (
    <SummaryCard
      title={t('anemiaScreening', 'Tamizaje de Anemia')}
      isLoading={isLoading}
      error={error}
      canAdd={userHasAccess(growthDevelopmentWritePrivileges, session?.user)}
      onAdd={() => launchForm()}
      isAddDisabled={isFormLoading}
      rows={[
        { id: 'hemoglobin', label: t('lastHb', 'Última Hb'), value: lastHb !== null ? `${lastHb} g/dL` : null },
        ...(lastHb !== null
          ? [
              {
                id: 'classification',
                label: t('anemiaClassification', 'Clasificación'),
                value: classification ? (
                  <RecordedResult needsAttention={classification.needsAttention}>
                    {/* The concept is called "Ninguno", which says nothing beside "Clasificación". */}
                    {classification.needsAttention ? classification.display : t('noAnemia', 'Sin anemia')}
                  </RecordedResult>
                ) : (
                  t('hbRequiresAgeAndAltitude', 'Requiere corte por edad y corrección por altitud')
                ),
              },
            ]
          : []),
        { id: 'date', label: t('lastDate', 'Fecha'), value: lastDate },
        { id: 'next', label: t('nextScreening', 'Próximo tamizaje (orientativo)'), value: nextDueDate },
      ]}
      note={t(
        'anemiaScreeningDateHelp',
        'Confirme la fecha con el profesional según prematuridad, resultado de hemoglobina y suplementación.',
      )}
    />
  );
};

export default AnemiaScreening;
