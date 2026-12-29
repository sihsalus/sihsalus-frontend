import { Tag, type TagProps } from '@carbon/react';
import React from 'react';
import { useTranslation } from 'react-i18next';

interface BedStatus {
  color: TagProps<'div'>['type'];
  label: string;
  value: string;
}

/** The status of a bed that anybody can use. */
export const availableStatus = 'AVAILABLE';
/** The server gives it to a bed when a patient is assigned to it, and takes it away when the patient leaves. */
export const occupiedStatus = 'OCCUPIED';

export function useBedStatuses(): Array<BedStatus> {
  const { t } = useTranslation();

  return [
    { color: 'green', label: t('statusAvailable', 'Available'), value: availableStatus },
    { color: 'blue', label: t('statusOccupied', 'Occupied'), value: occupiedStatus },
    { color: 'gray', label: t('statusCleaning', 'Cleaning'), value: 'CLEANING' },
    { color: 'gray', label: t('statusMaintenance', 'Maintenance'), value: 'MAINTENANCE' },
    { color: 'gray', label: t('statusIsolation', 'Isolation'), value: 'ISOLATION' },
  ];
}

/** The status of a bed. The server accepts any text, and one that is not known is shown as it is. */
export const BedStatusTag: React.FC<{ status: string }> = ({ status }) => {
  const known = useBedStatuses().find(({ value }) => value === status);

  return (
    <Tag size="md" type={known?.color ?? 'gray'}>
      {known?.label ?? status}
    </Tag>
  );
};
