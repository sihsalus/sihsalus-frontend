import { Button, Tag, Tile } from '@carbon/react';
import { Add, Edit } from '@carbon/react/icons';
import { formatDate, parseDate, useConfig } from '@openmrs/esm-framework';
import { ErrorState } from '@openmrs/esm-patient-common-lib';
import { RequirePrivilege } from '@sihsalus/esm-rbac';
import React, { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import type { ConfigObject } from '../../../../config-schema';
import { prenatalCareEditPrivilege } from '../../../../constants';
import { useBirthPlan } from '../../../../hooks/useBirthPlan';
import { useMaternalFormIdentifierLauncher } from '../../../../hooks/useMaternalFormLauncher';

import styles from './birth-plan.scss';

interface BirthPlanProps {
  patientUuid: string;
}

/**
 * Widget de plan de parto según NTS 105-MINSA.
 * Muestra el último registro del plan, sea en la ficha completa o por consultas (OBST-004).
 */
const BirthPlan: React.FC<BirthPlanProps> = ({ patientUuid }) => {
  const { t } = useTranslation('@sihsalus/esm-salud-materna-app');
  const config = useConfig<ConfigObject>();
  const { hasBirthPlan, planDate, deliveryPlace, transport, encounterUuid, formUuid, isLoading, error, mutate } =
    useBirthPlan(patientUuid);

  const { launchForm } = useMaternalFormIdentifierLauncher(
    // A plan written one consultation at a time is corrected in the form that recorded it.
    formUuid || config.birthPlan?.formUuid || config.formsList?.birthPlanForm,
    t('birthPlan', 'Plan de Parto'),
    patientUuid,
  );
  const handleLaunchBirthPlanForm = useCallback(
    () => launchForm(encounterUuid ?? '', mutate),
    [encounterUuid, launchForm, mutate],
  );

  if (error) return <ErrorState error={error} headerTitle={t('birthPlan')} />;

  if (isLoading) return <Tile className={styles.card}>{t('loading', 'Loading...')}</Tile>;

  return (
    <Tile className={styles.card}>
      <div className={styles.header}>
        <h5>{t('birthPlan', 'Plan de Parto')}</h5>
        <div className={styles.headerActions}>
          <Tag type={hasBirthPlan ? 'green' : 'red'} size="sm">
            {hasBirthPlan ? t('elaborated', 'Elaborado') : t('pending', 'Pending')}
          </Tag>
          <RequirePrivilege privilege={prenatalCareEditPrivilege} hideUnauthorized>
            <Button
              kind="ghost"
              size="sm"
              renderIcon={hasBirthPlan ? Edit : Add}
              onClick={handleLaunchBirthPlanForm}
              iconDescription={hasBirthPlan ? t('editBirthPlan', 'Editar plan') : t('createBirthPlan', 'Crear plan')}
            >
              {hasBirthPlan ? t('edit', 'Edit') : t('create', 'Crear')}
            </Button>
          </RequirePrivilege>
        </div>
      </div>
      <div className={styles.content}>
        {hasBirthPlan ? null : <p>{t('birthPlanNotRecorded', 'No birth plan is recorded for this pregnancy.')}</p>}
        {planDate ? (
          <div className={styles.row}>
            <span className={styles.label}>{t('birthPlanLastRecord', 'Last record')}:</span>
            <span className={styles.value}>{formatDate(parseDate(planDate), { noToday: true, time: false })}</span>
          </div>
        ) : null}
        {deliveryPlace ? (
          <div className={styles.row}>
            <span className={styles.label}>{t('birthPlanPlace', 'Place of delivery')}:</span>
            <span className={styles.value}>{deliveryPlace}</span>
          </div>
        ) : null}
        {transport ? (
          <div className={styles.row}>
            <span className={styles.label}>{t('birthPlanTransport', 'Transport')}:</span>
            <span className={styles.value}>{transport}</span>
          </div>
        ) : null}
      </div>
    </Tile>
  );
};

export default BirthPlan;
