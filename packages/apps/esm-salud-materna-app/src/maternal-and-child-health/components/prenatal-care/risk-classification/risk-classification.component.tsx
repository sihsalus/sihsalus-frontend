import { Tag, Tile } from '@carbon/react';
import { ErrorState } from '@openmrs/esm-patient-common-lib';
import React from 'react';
import { useTranslation } from 'react-i18next';

import { useObstetricRisk } from '../../../../hooks/useObstetricRisk';

import styles from './risk-classification.scss';

interface RiskClassificationProps {
  patientUuid: string;
}

const RISK_TAG_TYPE: Record<string, 'green' | 'red' | 'magenta' | 'gray'> = {
  bajo: 'green',
  alto: 'red',
  'muy-alto': 'magenta',
  indeterminado: 'gray',
};

const RISK_LABELS: Record<string, string> = {
  bajo: 'Bajo Riesgo',
  alto: 'Alto Riesgo',
  'muy-alto': 'Muy Alto Riesgo',
  indeterminado: 'Sin Evaluar',
};

/**
 * Clasificación de riesgo obstétrico registrada en la gestación. Sin una clasificación no se muestra nada:
 * los formularios actuales no la preguntan, y «Sin evaluar» pediría un dato que no hay dónde escribir.
 */
const RiskClassification: React.FC<RiskClassificationProps> = ({ patientUuid }) => {
  const { t } = useTranslation('@sihsalus/esm-salud-materna-app');
  const { riskLevel, riskFactors, lastEvaluationDate, isLoading, error } = useObstetricRisk(patientUuid);

  if (error) return <ErrorState error={error} headerTitle={t('obstetricRisk')} />;

  if (isLoading || riskLevel === 'indeterminado') return null;

  return (
    <Tile className={styles.card}>
      <div className={styles.header}>
        <h5>{t('obstetricRisk', 'Riesgo Obstétrico')}</h5>
        <Tag type={RISK_TAG_TYPE[riskLevel]} size="sm">
          {t(`risk_${riskLevel}`, RISK_LABELS[riskLevel])}
        </Tag>
      </div>
      <div className={styles.content}>
        {riskFactors.length > 0 ? (
          <div className={styles.factors}>
            <span className={styles.label}>{t('riskFactors', 'Factores de riesgo')}:</span>
            <ul className={styles.factorList}>
              {riskFactors.map((factor, idx) => (
                <li key={idx}>{factor}</li>
              ))}
            </ul>
          </div>
        ) : (
          <p className={styles.noData}>{t('noRiskFactors', 'No se han evaluado factores de riesgo')}</p>
        )}
        {lastEvaluationDate && (
          <div className={styles.row}>
            <span className={styles.label}>{t('lastEvaluation', 'Última evaluación')}:</span>
            <span className={styles.value}>{lastEvaluationDate}</span>
          </div>
        )}
      </div>
    </Tile>
  );
};

export default RiskClassification;
