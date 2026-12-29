import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { type ShiftKind, type ShiftStatus } from './roster';

/** How the page calls each kind of shift and each of its states. */
export function useShiftNames() {
  const { t } = useTranslation();

  return useMemo(() => {
    const kinds: Record<ShiftKind, string> = {
      morning: t('morningShift', 'Turno mañana'),
      afternoon: t('afternoonShift', 'Turno tarde'),
      dayGuard: t('dayGuard', 'Guardia diurna'),
      nightGuard: t('nightGuard', 'Guardia nocturna'),
      communityGuard: t('communityGuard', 'Guardia comunitaria'),
      onCall: t('onCallGuard', 'Guardia de retén'),
      other: t('otherShift', 'Otro horario'),
    };
    const statuses: Record<ShiftStatus, string> = {
      draft: t('draft', 'Borrador'),
      published: t('published', 'Publicado'),
      suspended: t('suspended', 'Suspendido'),
    };
    return { kinds, statuses };
  }, [t]);
}
