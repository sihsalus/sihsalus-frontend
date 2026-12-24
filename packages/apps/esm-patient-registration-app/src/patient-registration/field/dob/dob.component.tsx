import { ContentSwitcher, Layer, Switch, TextInput } from '@carbon/react';
import { age, OpenmrsDatePicker, useConfig } from '@openmrs/esm-framework';
import {
  calendarDateToLocalDate,
  compareCalendarDates,
  getDaysInCalendarMonth,
  getLocalCalendarDate,
  getOldestAllowedPatientBirthdate,
  MAX_PATIENT_AGE_MONTHS_REMAINDER,
  MAX_PATIENT_AGE_YEARS,
  subtractCalendarAge,
} from '@openmrs/esm-utils';
import { useField } from 'formik';
import React, { type ChangeEvent, useCallback, useContext } from 'react';
import { useTranslation } from 'react-i18next';

import { type RegistrationConfig } from '../../../config-schema';
import { moduleName } from '../../../constants';
import { PatientRegistrationContext } from '../../patient-registration-context';
import { SectionLink } from '../../ui-components/section-link/section-link.component';
import {
  shouldPreventPlainNumberKey,
  shouldPreventPlainNumberPaste,
  validatePlainNumberInput,
} from '../../utils/plain-number-input';
import { isMinorPatient } from '../../validation/patient-registration-validation';
import styles from '../field.scss';

export const calcBirthdate = (
  yearDelta: string | number,
  monthDelta: string | number,
  dateOfBirth: RegistrationConfig['fieldConfigurations']['dateOfBirth'],
  referenceDate = new Date(),
) => {
  if (yearDelta === '' && monthDelta === '') {
    return null;
  }
  const { enabled, month, dayOfMonth } = dateOfBirth.useEstimatedDateOfBirth;
  const years = Number(yearDelta);
  const months = Number(monthDelta);
  const referenceCalendarDate = getLocalCalendarDate(referenceDate);
  let estimatedBirthdate = subtractCalendarAge(referenceCalendarDate, years, months);

  if (!estimatedBirthdate) {
    return null;
  }

  const configuredMonth = month + 1;
  if (
    enabled &&
    Number.isInteger(configuredMonth) &&
    configuredMonth >= 1 &&
    configuredMonth <= 12 &&
    Number.isInteger(dayOfMonth) &&
    dayOfMonth >= 1
  ) {
    estimatedBirthdate = {
      year: estimatedBirthdate.year,
      month: configuredMonth,
      day: Math.min(dayOfMonth, getDaysInCalendarMonth(estimatedBirthdate.year, configuredMonth)),
    };
  }

  // A configured proxy date must still remain inside OpenMRS' accepted window.
  const oldestAllowedBirthdate = getOldestAllowedPatientBirthdate(referenceCalendarDate);
  if (oldestAllowedBirthdate && compareCalendarDates(estimatedBirthdate, oldestAllowedBirthdate) < 0) {
    estimatedBirthdate = oldestAllowedBirthdate;
  } else if (compareCalendarDates(estimatedBirthdate, referenceCalendarDate) > 0) {
    estimatedBirthdate = referenceCalendarDate;
  }

  return calendarDateToLocalDate(estimatedBirthdate);
};

const estimatedYearsConstraints = {
  integer: true,
  max: MAX_PATIENT_AGE_YEARS,
  min: 0,
  nonNegative: true,
};
const estimatedMonthsConstraints = {
  integer: true,
  max: MAX_PATIENT_AGE_MONTHS_REMAINDER,
  min: 0,
  nonNegative: true,
};

const preventInvalidEstimatedAgeKey =
  (constraints: typeof estimatedYearsConstraints | typeof estimatedMonthsConstraints) =>
  (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }

    if (shouldPreventPlainNumberKey(event.key, constraints)) {
      event.preventDefault();
    }
  };

const preventInvalidEstimatedAgePaste =
  (constraints: typeof estimatedYearsConstraints | typeof estimatedMonthsConstraints) =>
  (event: React.ClipboardEvent<HTMLInputElement>) => {
    if (shouldPreventPlainNumberPaste(event.clipboardData.getData('text'), constraints)) {
      event.preventDefault();
    }
  };

export const DobField: React.FC = () => {
  const { t } = useTranslation(moduleName);
  const {
    fieldConfigurations: { dateOfBirth },
  } = useConfig<RegistrationConfig>();
  const allowEstimatedBirthDate = dateOfBirth?.allowEstimatedDateOfBirth;
  const [{ value: dobUnknown }] = useField('birthdateEstimated');
  const [birthdate, birthdateMeta] = useField('birthdate');
  const [yearsEstimated, yearsEstimateMeta] = useField('yearsEstimated');
  const [monthsEstimated, monthsEstimateMeta] = useField('monthsEstimated');
  const { setFieldValue, setFieldTouched } = useContext(PatientRegistrationContext);
  const isMinor = isMinorPatient({
    birthdate: birthdate.value,
    birthdateEstimated: dobUnknown,
    yearsEstimated: yearsEstimated.value,
    monthsEstimated: monthsEstimated.value,
  });
  const patientAge = birthdate.value && !dobUnknown && !birthdateMeta.error ? age(birthdate.value) : null;
  const today = new Date();
  const oldestAllowedBirthdate = getOldestAllowedPatientBirthdate(getLocalCalendarDate(today));
  const minimumBirthdate = oldestAllowedBirthdate
    ? (calendarDateToLocalDate(oldestAllowedBirthdate) ?? undefined)
    : undefined;

  const onToggle = useCallback(
    (e: { name?: string | number }) => {
      const birthdateEstimated = e.name === 'unknown';
      setFieldValue('birthdateEstimated', birthdateEstimated);
      setFieldValue('birthdate', '');
      setFieldValue('yearsEstimated', '');
      setFieldValue('monthsEstimated', '');
      setFieldTouched('birthdateEstimated', true, false);
    },
    [setFieldTouched, setFieldValue],
  );

  const onDateChange = useCallback(
    (birthdate: Date) => {
      setFieldValue('birthdate', birthdate);
      setFieldTouched('birthdate', true, false);
    },
    [setFieldValue, setFieldTouched],
  );

  const onEstimatedYearsChange = useCallback(
    (ev: ChangeEvent<HTMLInputElement>) => {
      if (!ev.target.value.trim()) {
        setFieldValue('yearsEstimated', '');
        setFieldValue('birthdate', calcBirthdate('', monthsEstimateMeta.value, dateOfBirth));
        return;
      }

      const years = validatePlainNumberInput(ev.target.value, estimatedYearsConstraints).parsedValue;

      if (years != null) {
        setFieldValue('yearsEstimated', years);
        setFieldValue('birthdate', calcBirthdate(years, monthsEstimateMeta.value, dateOfBirth));
      }
    },
    [setFieldValue, dateOfBirth, monthsEstimateMeta.value],
  );

  const onEstimatedMonthsChange = useCallback(
    (ev: ChangeEvent<HTMLInputElement>) => {
      if (!ev.target.value.trim()) {
        setFieldValue('monthsEstimated', '');
        setFieldValue('birthdate', calcBirthdate(yearsEstimateMeta.value, '', dateOfBirth));
        return;
      }

      const months = validatePlainNumberInput(ev.target.value, estimatedMonthsConstraints).parsedValue;

      if (months != null) {
        setFieldValue('monthsEstimated', months);
        setFieldValue('birthdate', calcBirthdate(yearsEstimateMeta.value, months, dateOfBirth));
      }
    },
    [setFieldValue, dateOfBirth, yearsEstimateMeta.value],
  );

  const updateBirthdate = useCallback(() => {
    setFieldValue('birthdate', calcBirthdate(yearsEstimateMeta.value, monthsEstimateMeta.value, dateOfBirth));
    setFieldTouched('yearsEstimated', true, false);
    setFieldTouched('monthsEstimated', true, false);
    setFieldTouched('birthdate', true, false);
  }, [setFieldValue, setFieldTouched, monthsEstimateMeta, yearsEstimateMeta, dateOfBirth]);

  return (
    <div className={styles.halfWidthInDesktopView}>
      <h4 className={`${styles.productiveHeading02Light} ${styles.requiredHeading}`}>
        {t('birthFieldLabelText', 'Birth')}
      </h4>
      {(allowEstimatedBirthDate || dobUnknown) && (
        <div className={styles.dobField}>
          <div className={styles.dobContentSwitcherLabel}>
            <span className={styles.label01}>{t('dobToggleLabelText', 'Date of birth known?')}</span>
          </div>
          <ContentSwitcher onChange={onToggle} selectedIndex={dobUnknown ? 1 : 0}>
            <Switch name="known" text={t('yes', 'Yes')} />
            <Switch name="unknown" text={t('no', 'No')} />
          </ContentSwitcher>
        </div>
      )}
      <Layer>
        {!dobUnknown ? (
          <div className={styles.dobField}>
            <OpenmrsDatePicker
              id="birthdate"
              data-testid="birthdate"
              {...birthdate}
              onChange={onDateChange}
              onBlur={() => setFieldTouched('birthdate', true, false)}
              minDate={minimumBirthdate}
              maxDate={today}
              isRequired
              labelText={t('dateOfBirthLabelText', 'Date of birth')}
              isInvalid={!!(birthdateMeta.touched && birthdateMeta.error)}
              invalidText={t(birthdateMeta.error)}
              value={birthdate.value}
            />
          </div>
        ) : (
          <div className={styles.grid}>
            <div className={styles.dobField}>
              <TextInput
                {...yearsEstimated}
                id="yearsEstimated"
                type="number"
                name={yearsEstimated.name}
                onChange={onEstimatedYearsChange}
                onKeyDown={preventInvalidEstimatedAgeKey(estimatedYearsConstraints)}
                onPaste={preventInvalidEstimatedAgePaste(estimatedYearsConstraints)}
                labelText={t('estimatedAgeInYearsLabelText', 'Estimated age in years')}
                invalid={!!(yearsEstimateMeta.touched && yearsEstimateMeta.error)}
                invalidText={yearsEstimateMeta.error && t(yearsEstimateMeta.error)}
                value={yearsEstimated.value}
                min={0}
                max={estimatedYearsConstraints.max}
                required={monthsEstimated.value === ''}
                onBlur={(e) => {
                  yearsEstimated.onBlur(e);
                  setFieldTouched('yearsEstimated', true, false);
                  updateBirthdate();
                }}
              />
            </div>
            <div className={styles.dobField}>
              <TextInput
                {...monthsEstimated}
                id="monthsEstimated"
                type="number"
                name={monthsEstimated.name}
                onChange={onEstimatedMonthsChange}
                onKeyDown={preventInvalidEstimatedAgeKey(estimatedMonthsConstraints)}
                onPaste={preventInvalidEstimatedAgePaste(estimatedMonthsConstraints)}
                labelText={t('estimatedAgeInMonthsLabelText', 'Estimated age in months')}
                invalid={!!(monthsEstimateMeta.touched && monthsEstimateMeta.error)}
                invalidText={monthsEstimateMeta.error && t(monthsEstimateMeta.error)}
                value={monthsEstimated.value}
                min={0}
                max={estimatedMonthsConstraints.max}
                helperText={t('estimatedAgeInMonthsHelperText', 'Optional; enter 0 to 11 additional months')}
                onBlur={(e) => {
                  monthsEstimated.onBlur(e);
                  setFieldTouched('monthsEstimated', true, false);
                  updateBirthdate();
                }}
              />
            </div>
          </div>
        )}
      </Layer>
      {patientAge || isMinor ? (
        <p className={styles.fieldNote}>
          {patientAge ? <span>{patientAge}</span> : null}
          {isMinor ? (
            <SectionLink sectionId="responsiblePerson">
              {t('minorNeedsResponsible', 'Minor: record the responsible person')}
            </SectionLink>
          ) : null}
        </p>
      ) : null}
    </div>
  );
};
