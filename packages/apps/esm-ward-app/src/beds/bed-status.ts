import { useTranslation } from 'react-i18next';
import { type BedLayout, type BedStatus } from '../types';

/** Why an empty bed cannot receive a patient yet, if there is a reason. */
export function useBedStatusText() {
  const { t } = useTranslation();
  const texts: Partial<Record<BedStatus, string>> = {
    CLEANING: t('bedInCleaning', 'In cleaning'),
    ISOLATION: t('bedInIsolation', 'In isolation'),
    MAINTENANCE: t('bedInMaintenance', 'In maintenance'),
  };

  return (status: BedStatus) => texts[status];
}

/** An empty bed that is ready for a patient. */
export const isFreeBed = ({ patients, status }: Pick<BedLayout, 'patients' | 'status'>) =>
  !patients?.length && !['CLEANING', 'ISOLATION', 'MAINTENANCE'].includes(status);
