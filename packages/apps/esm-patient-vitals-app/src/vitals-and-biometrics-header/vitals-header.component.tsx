import { Button, InlineLoading, Tag, Toggletip, ToggletipButton, ToggletipContent } from '@carbon/react';
import { ArrowRight, Information } from '@carbon/react/icons';
import {
  ConfigurableLink,
  formatDate,
  parseDate,
  useConfig,
  userHasAccess,
  useSession,
  type Visit,
} from '@openmrs/esm-framework';
import { ErrorState, useVisitOrOfflineVisit } from '@openmrs/esm-patient-common-lib';
import dayjs from 'dayjs';
import duration from 'dayjs/plugin/duration';
import isToday from 'dayjs/plugin/isToday';
import React, { useCallback } from 'react';
import { Trans, useTranslation } from 'react-i18next';

dayjs.extend(isToday);
dayjs.extend(duration);

import {
  getLatestMeasurements,
  interpretBloodPressure,
  shouldShowBmi,
  useVitalsAndBiometrics,
  useVitalsConceptMetadata,
} from '../common';
import { type ConfigObject } from '../config-schema';
import { launchVitalsAndBiometricsForm as launchForm } from '../utils';
import { isMuacApplicableAge } from '../vitals-biometrics-form/vitals-biometrics-form.utils';
import styles from './vitals-header.scss';
import VitalsHeaderItem from './vitals-header-item.component';

interface VitalsHeaderProps {
  patientUuid: string;

  /**
   * This is useful for extensions slots using the Vitals Header
   */
  hideLinks?: boolean;

  patient?: fhir.Patient;
  visitContext?: Visit;
  launchCustomVitalsForm?: () => void;
}

const VitalsHeader: React.FC<VitalsHeaderProps> = ({
  patientUuid,
  hideLinks = false,
  patient,
  visitContext,
  launchCustomVitalsForm,
}) => {
  const { t } = useTranslation();
  const session = useSession();
  const canEdit = userHasAccess('app:hoja.clinica.signosVitales.editar', session?.user);
  const config = useConfig<ConfigObject>();
  const {
    data: conceptUnits,
    conceptMetadata,
    conceptRangeMap,
    error: conceptsError,
    isLoading: isLoadingConcepts,
  } = useVitalsConceptMetadata();
  const {
    data: vitals,
    isLoading,
    isValidating,
    error: vitalsError,
    getReferenceRange,
  } = useVitalsAndBiometrics(patientUuid, 'both');
  const vitalsOverdueThresholdHours = config.vitals.vitalsOverdueThresholdHours ?? 12;
  const latestMeasurements = getLatestMeasurements(vitals, vitalsOverdueThresholdHours);
  const { currentVisit } = useVisitOrOfflineVisit(patientUuid);

  const launchVitalsAndBiometricsForm = useCallback(() => {
    if (launchCustomVitalsForm) {
      launchCustomVitalsForm();
      return;
    }
    launchForm(visitContext && !visitContext.stopDatetime ? visitContext : currentVisit, config);
  }, [config, currentVisit, launchCustomVitalsForm, visitContext]);

  const showBmi = shouldShowBmi(patient, config.biometrics);
  const showMuac = patient?.birthDate ? isMuacApplicableAge(patient.birthDate) : true;

  if (isLoading || isLoadingConcepts) {
    return (
      <InlineLoading role="progressbar" className={styles.loading} description={`${t('loading', 'Loading')} ...`} />
    );
  }

  if (vitalsError || conceptsError) {
    return (
      <ErrorState
        error={(vitalsError ?? conceptsError) as Error}
        headerTitle={t('vitalsAndBiometrics', 'Vitals and biometrics')}
      />
    );
  }

  if (latestMeasurements) {
    const { date, recordedAt, values } = latestMeasurements;
    const isActiveVisit = visitContext ? !visitContext.stopDatetime : Boolean(currentVisit?.uuid);
    const showsHistoryLink = !globalThis.location?.pathname?.includes('/chart/vitals-and-biometrics');

    const vitalsTakenTimeAgo = dayjs.duration(dayjs().diff(date));
    const areVitalsOverdue = isActiveVisit && vitalsTakenTimeAgo.asHours() >= vitalsOverdueThresholdHours;

    // Only whole units that have passed: rounding up would show 13 hours as 1 day.
    const vitalsOverdueDayCount = Math.floor(vitalsTakenTimeAgo.asDays());
    const hoursSinceVitalsTaken = Math.floor(vitalsTakenTimeAgo.asHours());

    // The translations number the children: the text is <0> and the age is <1>. A separate {' '} would take that place
    // and the age would not be shown.
    let overdueVitalsTagContent: React.ReactNode;
    if (hoursSinceVitalsTaken < 1) {
      overdueVitalsTagContent = (
        <Trans i18nKey="lessThanOneHourOldVitals">
          <span>
            These vitals are <strong>less than 1 hour old</strong>
          </span>
        </Trans>
      );
    } else if (vitalsOverdueDayCount < 1) {
      const hoursLabel = hoursSinceVitalsTaken === 1 ? 'hour old' : 'hours old';
      overdueVitalsTagContent = (
        <Trans
          i18nKey={hoursSinceVitalsTaken === 1 ? 'hoursOldVitals_one' : 'hoursOldVitals_other'}
          count={hoursSinceVitalsTaken}
        >
          <span>
            {'These vitals are '}
            <strong>
              {hoursSinceVitalsTaken} {hoursLabel}
            </strong>
          </span>
        </Trans>
      );
    } else if (vitalsOverdueDayCount >= 1 && vitalsOverdueDayCount < 7) {
      const daysLabel = vitalsOverdueDayCount === 1 ? 'day old' : 'days old';
      overdueVitalsTagContent = (
        <Trans
          i18nKey={vitalsOverdueDayCount === 1 ? 'daysOldVitals_one' : 'daysOldVitals_other'}
          count={vitalsOverdueDayCount}
        >
          <span>
            {'These vitals are '}
            <strong>
              {vitalsOverdueDayCount} {daysLabel}
            </strong>
          </span>
        </Trans>
      );
    } else if (vitalsOverdueDayCount >= 7 && vitalsOverdueDayCount <= 14) {
      overdueVitalsTagContent = (
        <Trans i18nKey="overOneWeekOldVitals">
          <span>
            These vitals are <strong>over one week old</strong>
          </span>
        </Trans>
      );
    } else {
      overdueVitalsTagContent = (
        <Trans i18nKey="outOfDateVitals">
          <span>
            These vitals are <strong>out of date</strong>
          </span>
        </Trans>
      );
    }

    return (
      <div className={styles.container}>
        <div className={styles.vitalsHeader}>
          <div className={styles.headerItems}>
            <span className={styles.heading}>{t('vitalsAndBiometrics', 'Vitals and biometrics')}</span>
            <span className={styles.bodyText}>{formatDate(parseDate(date), { day: true, time: true })}</span>
            {areVitalsOverdue ? (
              <Tag className={styles.tag} type="red">
                <span className={styles.overdueIndicator}>{overdueVitalsTagContent}</span>
              </Tag>
            ) : null}
          </div>
          {isValidating ? (
            <div className={styles.backgroundDataFetchingIndicator}>
              <span>
                <InlineLoading />
              </span>
            </div>
          ) : null}
          {!hideLinks && (canEdit || showsHistoryLink) && (
            <div className={styles.buttonContainer}>
              {showsHistoryLink && (
                <ConfigurableLink
                  aria-label={t('vitalsHistory', 'Vitals history')}
                  className={styles.link}
                  to={`${globalThis.spaBase}/patient/${patientUuid}/chart/vitals-and-biometrics`}
                >
                  {t('history', 'History')}
                </ConfigurableLink>
              )}
              {canEdit && conceptRangeMap?.size > 0 && (
                <Toggletip>
                  <ToggletipButton label={t('viewNormalRanges', 'View normal ranges')}>
                    <Information />
                  </ToggletipButton>
                  <ToggletipContent>
                    <table>
                      <thead>
                        <tr>
                          <th>{t('vital', 'Vital')}</th>
                          <th>{t('normalRange', 'Normal range')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {Array.from(conceptRangeMap.entries()).map(([uuid, metadata]) => {
                          const range = getReferenceRange(uuid);
                          return (
                            <tr key={uuid}>
                              <td>{metadata.display}</td>
                              <td>
                                {range?.lowNormal != null && range.hiNormal != null
                                  ? `${range.lowNormal} – ${range.hiNormal} ${metadata.units ?? ''}`
                                  : t('notAvailable', 'N/A')}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </ToggletipContent>
                </Toggletip>
              )}
              {canEdit && (
                <Button
                  className={styles.recordVitalsButton}
                  data-openmrs-role="Record Vitals"
                  kind="ghost"
                  onClick={launchVitalsAndBiometricsForm}
                  size="sm"
                >
                  {t('recordVitals', 'Record vitals')}
                  <ArrowRight size={16} className={styles.recordVitalsIconButton} />
                </Button>
              )}
            </div>
          )}
        </div>
        <div className={styles.rowContainer}>
          <div className={styles.row}>
            <VitalsHeaderItem
              interpretation={interpretBloodPressure(
                values.systolic,
                values.diastolic,
                config?.concepts,
                conceptMetadata,
                values.systolicRenderInterpretation,
                values.diastolicRenderInterpretation,
              )}
              recordedAt={recordedAt.systolic}
              unitName={t('bp', 'BP')}
              unitSymbol={(values.systolic && conceptUnits.get(config.concepts.systolicBloodPressureUuid)) ?? ''}
              value={`${values.systolic ?? '--'} / ${values.diastolic ?? '--'}`}
            />
            <VitalsHeaderItem
              interpretation={values.pulseRenderInterpretation}
              recordedAt={recordedAt.pulse}
              unitName={t('heartRate', 'Heart rate')}
              unitSymbol={(values.pulse && conceptUnits.get(config.concepts.pulseUuid)) ?? ''}
              value={values.pulse ?? '--'}
            />
            <VitalsHeaderItem
              interpretation={values.respiratoryRateRenderInterpretation}
              recordedAt={recordedAt.respiratoryRate}
              unitName={t('respiratoryRate', 'R. rate')}
              unitSymbol={(values.respiratoryRate && conceptUnits.get(config.concepts.respiratoryRateUuid)) ?? ''}
              value={values.respiratoryRate ?? '--'}
            />
            <VitalsHeaderItem
              interpretation={values.spo2RenderInterpretation}
              recordedAt={recordedAt.spo2}
              unitName={t('spo2', 'SpO2')}
              unitSymbol={(values.spo2 && conceptUnits.get(config.concepts.oxygenSaturationUuid)) ?? ''}
              value={values.spo2 ?? '--'}
            />
            <VitalsHeaderItem
              interpretation={values.temperatureRenderInterpretation}
              recordedAt={recordedAt.temperature}
              unitName={t('temperatureAbbreviated', 'Temp')}
              unitSymbol={(values.temperature && conceptUnits.get(config.concepts.temperatureUuid)) ?? ''}
              value={values.temperature ?? '--'}
            />
            <VitalsHeaderItem
              recordedAt={recordedAt.weight}
              unitName={t('weight', 'Weight')}
              unitSymbol={(values.weight && conceptUnits.get(config.concepts.weightUuid)) ?? ''}
              value={values.weight ?? '--'}
            />
            <VitalsHeaderItem
              recordedAt={recordedAt.height}
              unitName={t('height', 'Height')}
              unitSymbol={(values.height && conceptUnits.get(config.concepts.heightUuid)) ?? ''}
              value={values.height ?? '--'}
            />
            {showBmi && (
              <VitalsHeaderItem
                recordedAt={recordedAt.bmi}
                unitName={t('bmi', 'BMI')}
                unitSymbol={(values.bmi && config.biometrics['bmiUnit']) ?? ''}
                value={values.bmi ?? '--'}
              />
            )}
            {showMuac && values.muac && (
              <VitalsHeaderItem
                recordedAt={recordedAt.muac}
                unitName={t('muac', 'MUAC')}
                unitSymbol={(values.muac && conceptUnits.get(config.concepts.midUpperArmCircumferenceUuid)) ?? ''}
                value={values.muac ?? '--'}
              />
            )}
            {values.abdominalCircumference && (
              <VitalsHeaderItem
                interpretation={values.abdominalCircumferenceRenderInterpretation}
                recordedAt={recordedAt.abdominalCircumference}
                unitName={t('abdominalCircumference', 'Abdominal circumference')}
                unitSymbol={
                  conceptUnits.get(config.concepts.abdominalCircumferenceUuid) ??
                  config.biometrics.abdominalCircumferenceUnit
                }
                value={values.abdominalCircumference}
              />
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.emptyStateVitalsHeader}>
      <div>
        <span className={styles.heading}>{t('vitalsAndBiometrics', 'Vitals and biometrics')}</span>
        <span className={styles.bodyText}>{t('noRecords', 'No records')}</span>
      </div>

      {!hideLinks && canEdit && (
        <Button className={styles.recordVitalsButton} kind="ghost" onClick={launchVitalsAndBiometricsForm} size="sm">
          {t('recordVitals', 'Record vitals')}
          <ArrowRight size={16} className={styles.recordVitalsIconButton} />
        </Button>
      )}
    </div>
  );
};

export default VitalsHeader;
