import { formatDate, userHasAccess, useSession } from '@openmrs/esm-framework';
import { MotherChildRelationships } from '@openmrs/esm-patient-common-lib';
import { RequirePrivilege } from '@sihsalus/esm-rbac';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { growthDevelopmentPrivilege, neonatalCarePrivilege } from '../constants';
import { groupCREDControlEncounters } from '../hooks/useCREDSchedule';
import useEncountersCRED from '../hooks/useEncountersCRED';
import { SummaryCard } from '../ui/summary-card.component';
import AnemiaScreening from './components/anemia-screening/anemia-screening.component';
import NutritionalAssessment from './components/child-nutrition/nutritional-assessment/nutritional-assessment.component';
import CredCheckups from './components/cred-controls-timeline/cred-checkups.component';
import DevelopmentOverview from './components/development-overview/development-overview.component';
import styles from './integrated-cred-dashboard.scss';

function RecentCREDRecords({ patientUuid }: { patientUuid: string }) {
  const { t } = useTranslation('@sihsalus/esm-cred-app');
  const { encounters, isLoading, error, controlNumberError } = useEncountersCRED(patientUuid);
  const recentRecords = useMemo(
    () =>
      groupCREDControlEncounters(encounters ?? [])
        .filter(({ encounterDatetime }) => encounterDatetime && Number.isFinite(Date.parse(encounterDatetime)))
        .sort((first, second) => Date.parse(second.encounterDatetime ?? '') - Date.parse(first.encounterDatetime ?? ''))
        .slice(0, 3),
    [encounters],
  );

  return (
    <SummaryCard
      title={t('credRecentRecords', 'Últimas atenciones')}
      isLoading={isLoading}
      error={error}
      rows={recentRecords.map(({ uuid, encounterDatetime, controlNumber }) => ({
        id: uuid,
        label: formatDate(new Date(encounterDatetime ?? ''), { time: true }),
        value:
          !controlNumberError && controlNumber !== undefined
            ? t('credRecordedControlNumber', 'Control {{number}}', { number: controlNumber })
            : t('credRecordWithoutNumber', 'Sin número de control'),
      }))}
      note={
        recentRecords.length
          ? undefined
          : t('credNoRecordedControls', 'No hay atenciones de crecimiento y desarrollo registradas.')
      }
    />
  );
}

interface IntegratedCredSummaryProps {
  patientUuid: string;
}

/** What to do next and the latest results; every card is the same one shown in its own tab. */
export default function IntegratedCredSummary({ patientUuid }: IntegratedCredSummaryProps) {
  const session = useSession();
  const canViewRelationships = Boolean(
    session?.authenticated &&
      session.user?.uuid &&
      userHasAccess('app:hoja.clinica', session.user) &&
      userHasAccess(neonatalCarePrivilege, session.user),
  );

  return (
    <div className={styles.cards}>
      <RequirePrivilege privilege={growthDevelopmentPrivilege} hideUnauthorized>
        <CredCheckups patientUuid={patientUuid} />
        <RecentCREDRecords patientUuid={patientUuid} />
        <NutritionalAssessment patientUuid={patientUuid} />
        <AnemiaScreening patientUuid={patientUuid} />
        <DevelopmentOverview patientUuid={patientUuid} />
      </RequirePrivilege>
      <MotherChildRelationships
        patientUuid={patientUuid}
        patientRole="child"
        canView={canViewRelationships}
        translationNamespace="@sihsalus/esm-cred-app"
      />
    </div>
  );
}
