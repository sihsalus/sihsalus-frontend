import { Dropdown, InlineNotification } from '@carbon/react';
import { isDesktop, useConfig, useLayoutType } from '@openmrs/esm-framework';
import { useTranslation } from 'react-i18next';
import { type ConfigObject } from '../../config-schema';
import { useOperationalQueueEntries } from '../../hooks/useOperationalQueueEntries';
import useQueueServices from '../../hooks/useQueueService';
import { getQueueEntryDateCriteria } from '../../store/queue-entry-date';
import { updateSelectedService, useServiceQueuesStore } from '../../store/store';
import { type Concept } from '../../types';
import { type Service } from '../metrics-container.component';
import { MetricsCard, MetricsCardBody, MetricsCardHeader, MetricsCardItem } from './metrics-card.component';

type ServiceListItem = Service | Concept;

export default function WaitingPatientsExtension() {
  const { t } = useTranslation();
  const layout = useLayoutType();
  const { selectedServiceUuid, selectedQueueLocationUuid, selectedQueueEntryDate } = useServiceQueuesStore();
  const { services } = useQueueServices();
  const {
    concepts: { defaultStatusConceptUuid },
  } = useConfig<ConfigObject>();

  const defaultServiceItem: Service = {
    display: `${t('all', 'All')}`,
  };

  const serviceItems: ServiceListItem[] = [defaultServiceItem, ...(services ?? [])];

  const selectedService = services?.find((service) => service.uuid === selectedServiceUuid);

  const { isLoading, error, queueEntries } = useOperationalQueueEntries({
    service: selectedServiceUuid,
    location: selectedQueueLocationUuid,
    isEnded: false,
    status: defaultStatusConceptUuid,
    ...getQueueEntryDateCriteria(selectedQueueEntryDate),
  });

  const urgentCount = queueEntries.filter((entry) => entry.priority?.display?.toLowerCase() === 'urgent').length;

  const handleServiceChange = ({ selectedItem }) => {
    const serviceUuid = selectedItem?.uuid ?? null;
    updateSelectedService(serviceUuid, selectedItem?.display ?? t('all', 'All'));
  };

  return (
    <MetricsCard>
      <MetricsCardHeader title={t('waitingFor', 'Waiting for') + ':'}>
        <Dropdown
          aria-label={t('waitingFor', 'Waiting for')}
          id="inline"
          initialSelectedItem={defaultServiceItem}
          items={serviceItems}
          itemToString={(item) =>
            item ? `${item.display} ${item.location?.display ? `- ${item.location.display}` : ''}` : ''
          }
          label=""
          selectedItem={selectedService ?? defaultServiceItem}
          titleText=""
          onChange={handleServiceChange}
          size={isDesktop(layout) ? 'sm' : 'lg'}
          type="inline"
        />
      </MetricsCardHeader>
      <MetricsCardBody>
        <MetricsCardItem label={t('patients', 'Patients')} value={isLoading || error ? '--' : queueEntries.length} />
        <MetricsCardItem
          label={t('urgent', 'Urgent')}
          value={!isLoading && !error && urgentCount > 0 ? urgentCount : null}
          color="red"
          small
        />
      </MetricsCardBody>
      {error && (
        <InlineNotification
          kind="error"
          hideCloseButton
          title={t('queueMetricsUnavailable', 'Queue metrics could not be loaded')}
        />
      )}
    </MetricsCard>
  );
}
