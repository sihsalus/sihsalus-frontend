import { ProgressBar, Tag } from '@carbon/react';
import { userHasAccess, useSession } from '@openmrs/esm-framework';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { growthDevelopmentWritePrivileges } from '../../../constants';
import { useCREDFormLauncher } from '../../../hooks/useCREDFormLauncher';
import { useSupplementationTracker } from '../../../hooks/useSupplementationTracker';
import { SummaryCard } from '../../../ui/summary-card.component';

interface SupplementationTrackerProps {
  patientUuid: string;
}

const SupplementationTracker: React.FC<SupplementationTrackerProps> = ({ patientUuid }) => {
  const { t } = useTranslation('@sihsalus/esm-cred-app');
  const session = useSession();
  const { hasRecords, delivered, total, percentage, isComplete, isLoading, error } =
    useSupplementationTracker(patientUuid);
  const { launchForm, isLoading: isFormLoading } = useCREDFormLauncher('supplementationForm');

  return (
    <SummaryCard
      title={t('mmnSupplementation', 'Suplementación MMN')}
      isLoading={isLoading}
      error={error}
      canAdd={userHasAccess(growthDevelopmentWritePrivileges, session?.user)}
      onAdd={() => launchForm()}
      isAddDisabled={isFormLoading}
      status={
        hasRecords && (
          <Tag type={isComplete ? 'green' : 'blue'} size="sm">
            {isComplete
              ? t('mmnDeliveryTargetReached', 'Meta de entregas alcanzada')
              : t('mmnDeliveriesInProgress', 'Entregas en curso')}
          </Tag>
        )
      }
      rows={[
        {
          id: 'deliveries',
          label: t('mmnDeliveries', 'Entregas de micronutrientes'),
          value: hasRecords ? `${Math.round(percentage)}%` : null,
        },
      ]}
      note={t(
        'mmnDescription',
        'Las entregas no confirman el consumo. Confirme dosis y duración según edad y prescripción.',
      )}
    >
      {hasRecords && (
        <ProgressBar
          label={t('mmnDeliveryProgress', '{{delivered}} sobres entregados / meta configurada: {{total}}', {
            delivered,
            total,
          })}
          value={percentage}
          size="small"
          status={isComplete ? 'finished' : 'active'}
        />
      )}
    </SummaryCard>
  );
};

export default SupplementationTracker;
