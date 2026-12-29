import { InlineNotice } from '@openmrs/esm-patient-common-lib';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { consultationHours, continuousHours, monthlyHours, needsReview, type reviewMonth } from './roster';

const listDays = (dates: Array<string>) => dates.map((date) => Number(date.slice(-2))).join(', ');

/** What to look at in somebody's month. It does not stop anybody, because the norm allows it with a reason. */
export const RosterWarnings: React.FC<{ review: ReturnType<typeof reviewMonth> }> = ({ review }) => {
  const { t } = useTranslation();
  const { closedRooms, hours, longConsultations, longStretches } = review;

  if (!needsReview(review)) {
    return null;
  }

  const warnings = [
    hours > monthlyHours &&
      t('tooManyHours', 'Suma {{hours}} horas y la jornada del mes es de {{limit}}.', { hours, limit: monthlyHours }),
    longStretches.length > 0 &&
      t('longStretches', 'Más de {{limit}} horas seguidas: días {{days}}.', {
        days: listDays(longStretches),
        limit: continuousHours,
      }),
    longConsultations.length > 0 &&
      t('longConsultations', 'Consulta de más de {{limit}} horas: días {{days}}.', {
        days: listDays(longConsultations),
        limit: consultationHours,
      }),
    closedRooms.length > 0 &&
      t('closedRooms', 'Ambiente no disponible a esa hora: días {{days}}.', { days: listDays(closedRooms) }),
  ];

  return (
    <InlineNotice
      subtitle={warnings.filter(Boolean).join(' ')}
      title={t('reviewBeforePublishing', 'Revise antes de publicar')}
    />
  );
};
