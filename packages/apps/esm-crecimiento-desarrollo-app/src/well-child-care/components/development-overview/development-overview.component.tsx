import { Button, Tag } from '@carbon/react';
import { Education } from '@carbon/react/icons';
import { useConfig, usePatient, userHasAccess, useSession } from '@openmrs/esm-framework';
import React from 'react';
import { useTranslation } from 'react-i18next';
import type { ConfigObject } from '../../../config-schema';
import { growthDevelopmentWritePrivileges } from '../../../constants';
import { useCREDFormLauncher } from '../../../hooks/useCREDFormLauncher';
import { getCREDFormsForAgeGroup } from '../../../hooks/useCREDFormsForAgeGroup';
import { useDevelopmentScreenings } from '../../../hooks/useDevelopmentScreenings';
import { RecordedResult } from '../../../ui/recorded-result.component';
import { SummaryCard } from '../../../ui/summary-card.component';
import { calculateAgeInMonths } from '../../../utils/age-group-utils';

import styles from './development-overview.scss';

interface DevelopmentOverviewProps {
  patientUuid: string;
}

interface RecordButtonProps {
  formKey: keyof ConfigObject['formsList'];
  label: string;
}

function RecordButton({ formKey, label }: RecordButtonProps) {
  const { launchForm, isLoading } = useCREDFormLauncher(formKey);

  return (
    <Button kind="ghost" size="sm" renderIcon={Education} onClick={() => launchForm()} disabled={isLoading}>
      {label}
    </Button>
  );
}

/** Development tests of NTS 238 §6.6.8 and §6.6.9: last result, and which one corresponds to the child's age. */
const DevelopmentOverview: React.FC<DevelopmentOverviewProps> = ({ patientUuid }) => {
  const { t } = useTranslation('@sihsalus/esm-cred-app');
  const session = useSession();
  const canEdit = userHasAccess(growthDevelopmentWritePrivileges, session?.user);
  const config = useConfig<ConfigObject>();
  const { patient } = usePatient(patientUuid);
  const { results, isLoading, error } = useDevelopmentScreenings(patientUuid);
  const ageInMonths = patient?.birthDate ? calculateAgeInMonths(patient.birthDate) : null;
  const formsForAge = new Set(getCREDFormsForAgeGroup(config, patient?.birthDate).map(({ formKey }) => formKey));

  const tests = [
    {
      id: 'huanca',
      formKey: 'huancaNeurodevelopmentForm',
      fromMonths: 2,
      untilMonths: 37,
      title: t('huancaTitle', 'Vigilancia del desarrollo (Huanca Test)'),
      recordLabel: t('recordHuanca', 'Registrar Huanca'),
    },
    {
      id: 'edi',
      formKey: 'ediDevelopmentForm',
      fromMonths: 1,
      untilMonths: 61,
      title: t('ediTitle', 'Tamizaje del desarrollo (EDI)'),
      recordLabel: t('recordEdi', 'Registrar EDI'),
    },
    {
      id: 'autism',
      formKey: 'autismScreeningForm',
      fromMonths: 18,
      untilMonths: 31,
      title: t('mchatTitle', 'Tamizaje de autismo (M-CHAT-R/F)'),
      recordLabel: t('recordMchat', 'Registrar M-CHAT'),
    },
    {
      id: 'skills',
      formKey: 'expectedSkillsBehaviorsForm',
      fromMonths: 48,
      untilMonths: 144,
      title: t('expectedSkillsTitle', 'Habilidades y conductas esperadas'),
      recordLabel: t('recordExpectedSkills', 'Registrar habilidades'),
    },
  ] as const;

  const rows = tests.flatMap(({ id, formKey, fromMonths, untilMonths, title, recordLabel }) => {
    const result = results[id];
    const isApplicable = ageInMonths !== null && ageInMonths >= fromMonths && ageInMonths < untilMonths;
    if (!isApplicable && !result) return [];

    return {
      id,
      label: (
        <>
          {title}
          {formsForAge.has(formKey) && (
            <Tag className={styles.dueTag} type="blue" size="sm">
              {t('developmentTestDueAtAge', 'Corresponde a esta edad')}
            </Tag>
          )}
        </>
      ),
      value: result && (
        <RecordedResult needsAttention={result.needsAttention} date={result.date}>
          {result.display}
        </RecordedResult>
      ),
      action: canEdit && isApplicable && <RecordButton formKey={formKey} label={recordLabel} />,
    };
  });

  if (!isLoading && !error && rows.length === 0) return null;

  return (
    <SummaryCard
      title={t('developmentOverview', 'Evaluación del desarrollo')}
      isLoading={isLoading}
      error={error}
      rows={rows}
      note={t(
        'developmentTestsNote',
        'Aplique la ficha oficial y registre aquí el resultado. Fuera de su edad, una prueba procede por riesgo o captación tardía.',
      )}
    />
  );
};

export default DevelopmentOverview;
