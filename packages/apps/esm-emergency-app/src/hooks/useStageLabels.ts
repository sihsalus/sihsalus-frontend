import { useTranslation } from 'react-i18next';
import type { Stage } from '../utils/stage';

export function useStageLabels(): Record<Stage, string> {
  const { t } = useTranslation();

  return {
    waitingTriage: t('waitingTriage', 'Espera triaje'),
    inTriage: t('inTriage', 'En triaje'),
    waitingAttention: t('waitingAttention', 'Espera atención'),
    inAttention: t('inAttention', 'En atención'),
  };
}
