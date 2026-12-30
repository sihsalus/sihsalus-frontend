import { Button, Checkbox, InlineLoading, InlineNotification, Tag } from '@carbon/react';
import { Renew } from '@carbon/react/icons';
import {
  ConfigurableLink,
  formatDate,
  parseDate,
  showSnackbar,
  UserHasAccess,
  useConfig,
} from '@openmrs/esm-framework';
import React, { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { ConfigObject } from '../config-schema';

import {
  compareDemographics,
  type DemographicComparison,
  type DemographicField,
  demographicFields,
  getMissingToRegister,
  readLocalDemographics,
  readMinsaDemographics,
} from './demographics';
import {
  type DyakuProblem,
  getDyakuProblem,
  registerDyakuPatient,
  updateFromDyakuPatient,
} from './dyaku-patients.resource';
import styles from './dyaku-patients.scss';
import type { DyakuPatient, LocalPatient } from './dyaku-patients.types';
import { useDemographicLabels, useProblemTexts } from './use-dyaku-texts';

interface DyakuPatientComparisonProps {
  dni: string;
  localPatient: LocalPatient | null;
  /** Why the local record could not be read; without it, a null patient is not registered. */
  localProblem?: DyakuProblem;
  onReloadLocalPatient: () => Promise<unknown>;
  patient: DyakuPatient;
}

const DyakuPatientComparison: React.FC<DyakuPatientComparisonProps> = ({
  dni,
  localPatient,
  localProblem,
  onReloadLocalPatient,
  patient,
}) => {
  const { t } = useTranslation();
  const config = useConfig<ConfigObject>();
  const labels = useDemographicLabels();
  const problemTexts = useProblemTexts();
  const headingId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveProblem, setSaveProblem] = useState<DyakuProblem>();
  const [wasRegistered, setWasRegistered] = useState(false);
  const [choices, setChoices] = useState<Partial<Record<DemographicField, boolean>>>({});

  const minsa = readMinsaDemographics(patient);
  const rows: Array<DemographicComparison> = localPatient
    ? compareDemographics(minsa, readLocalDemographics(localPatient, config))
    : demographicFields.map((field) => ({ field, minsa: minsa[field], local: '', isDifferent: false }));
  const differentRows = rows.filter(({ isDifferent }) => isDifferent);
  // Filling a blank loses nothing; replacing what the staff wrote must be a decision.
  const isChosen = ({ field, local, isDifferent }: DemographicComparison) =>
    isDifferent && (choices[field] ?? local === '');
  const chosenFields = rows.filter(isChosen).map(({ field }) => field);

  const isInactive = patient.active === false;
  const canSave = config.dyaku.syncEnabled && !isInactive;
  const isAbsent = !localPatient && !localProblem;
  // Saved, but the search does not find it: offering to register again could duplicate the patient.
  const isUnconfirmed = isAbsent && wasRegistered && !isSaving;
  const noticeKey = saveProblem ?? (isUnconfirmed ? 'syncWriteUnconfirmed' : undefined);
  const missingToRegister = getMissingToRegister(minsa);
  const recordNumber = localPatient?.identifiers.find(
    ({ identifierType, voided }) => !voided && identifierType.uuid === config.dyaku.hscIdentifierTypeUuid,
  )?.identifier;

  const save = async (write: () => Promise<void>, onSaved: () => void) => {
    setIsSaving(true);
    setSaveProblem(undefined);
    try {
      await write();
      onSaved();
      setChoices({});
    } catch (error) {
      setSaveProblem(getDyakuProblem(error));
    }
    // Also after a failure: the server may have saved even if its answer was lost.
    await onReloadLocalPatient();
    setIsSaving(false);
    headingRef.current?.focus();
  };

  const register = () =>
    save(
      () => registerDyakuPatient(patient, config),
      () => setWasRegistered(true),
    );

  const update = () =>
    save(
      () => updateFromDyakuPatient(patient, localPatient.uuid, chosenFields, config),
      () => showSnackbar({ kind: 'success', title: t('dataUpdated', 'Data updated') }),
    );

  return (
    <section aria-labelledby={headingId} className={styles.panel}>
      <header className={styles.panelHeader}>
        <h2 className={styles.patientName} id={headingId} ref={headingRef} tabIndex={-1}>
          {[minsa.familyName, minsa.familyName2, minsa.givenNames].filter(Boolean).join(' ') || t('noName', 'No name')}
        </h2>
        <p className={styles.documents}>
          {t('dni', 'DNI')} {dni}
          {recordNumber ? ` · ${t('recordNumber', 'HC')} ${recordNumber}` : null}
        </p>
        <div>
          {isInactive ? <Tag type="red">{t('inactiveAtMinsa', 'Inactive at MINSA')}</Tag> : null}
          {isAbsent ? <Tag type="blue">{t('notRegistered', 'Not registered in SIH.SALUS')}</Tag> : null}
          {localPatient && differentRows.length ? (
            <Tag type="purple">{t('differentData', '{{count}} different items', { count: differentRows.length })}</Tag>
          ) : null}
          {localPatient && !differentRows.length ? (
            <Tag type="green">{t('dataMatches', 'The data matches')}</Tag>
          ) : null}
        </div>
      </header>

      {wasRegistered && localPatient ? (
        <InlineNotification
          hideCloseButton
          kind="success"
          lowContrast
          subtitle={t('completeRegistration', 'Now add the address, insurance and responsible person.')}
          title={t('patientRegistered', 'Patient registered')}
        />
      ) : null}
      {noticeKey ? (
        <InlineNotification
          hideCloseButton
          kind="error"
          lowContrast
          role="alert"
          subtitle={problemTexts[noticeKey]}
          title={t('notCompleted', 'It could not be completed')}
        />
      ) : null}
      {localProblem ? (
        <div className={styles.notice}>
          <InlineNotification
            hideCloseButton
            kind="error"
            lowContrast
            subtitle={problemTexts[localProblem]}
            title={t('localLookupProblem', 'It could not be compared with SIH.SALUS')}
          />
          {localProblem === 'syncIdentityAmbiguous' ? (
            <ConfigurableLink className={styles.link} to={`\${openmrsSpaBase}/search?query=${encodeURIComponent(dni)}`}>
              {t('findInSihsalus', 'Find in SIH.SALUS')}
            </ConfigurableLink>
          ) : (
            <Button kind="tertiary" onClick={() => onReloadLocalPatient()} renderIcon={Renew} size="md">
              {t('retry', 'Try again')}
            </Button>
          )}
        </div>
      ) : null}
      {canSave && isAbsent && missingToRegister.length ? (
        <InlineNotification
          hideCloseButton
          kind="warning"
          lowContrast
          subtitle={missingToRegister.map((field) => labels[field]).join(', ')}
          title={t('missingToRegister', 'MINSA lacks data to register the patient')}
        />
      ) : null}
      {canSave && differentRows.length ? (
        <p className={styles.hint}>{t('chooseData', 'Mark the data to replace with the MINSA data.')}</p>
      ) : null}

      <table className={localPatient ? `${styles.comparison} ${styles.sideBySide}` : styles.comparison}>
        <thead>
          <tr>
            <th scope="col">{t('dataItem', 'Data')}</th>
            <th scope="col">MINSA</th>
            {localPatient ? <th scope="col">SIH.SALUS</th> : null}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr className={row.isDifferent ? styles.different : undefined} key={row.field}>
              <th scope="row">
                {canSave && row.isDifferent ? (
                  <Checkbox
                    checked={isChosen(row)}
                    disabled={isSaving}
                    id={`${headingId}-${row.field}`}
                    labelText={labels[row.field]}
                    onChange={(_event, { checked }) =>
                      setChoices((previous) => ({ ...previous, [row.field]: checked }))
                    }
                  />
                ) : (
                  labels[row.field]
                )}
              </th>
              <td>
                <DemographicValue field={row.field} value={row.minsa} />
              </td>
              {localPatient ? (
                <td>
                  <DemographicValue field={row.field} value={row.local} />
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>

      <footer className={styles.actions}>
        {isSaving ? <InlineLoading description={t('saving', 'Saving…')} /> : null}
        {!isSaving && canSave && isAbsent && !wasRegistered && !missingToRegister.length ? (
          <UserHasAccess privilege={['Add Patients', 'Edit Patient Identifiers']}>
            <Button onClick={register} size="md">
              {t('registerPatient', 'Register patient')}
            </Button>
          </UserHasAccess>
        ) : null}
        {!isSaving && canSave && differentRows.length ? (
          <UserHasAccess privilege="Edit Patients">
            <Button disabled={!chosenFields.length} onClick={update} size="md">
              {chosenFields.length
                ? t('updateData', 'Update {{count}} items', { count: chosenFields.length })
                : t('update', 'Update')}
            </Button>
          </UserHasAccess>
        ) : null}
        {!isSaving && isAbsent && (!canSave || missingToRegister.length) ? (
          <ConfigurableLink className={styles.link} to="${openmrsSpaBase}/patient-registration">
            {t('goToRegistration', 'Go to patient registration')}
          </ConfigurableLink>
        ) : null}
        {!isSaving && localPatient ? (
          <>
            <ConfigurableLink className={styles.link} to={`\${openmrsSpaBase}/patient/${localPatient.uuid}/edit`}>
              {t('editData', 'Edit data')}
            </ConfigurableLink>
            <ConfigurableLink className={styles.link} to={`\${openmrsSpaBase}/patient/${localPatient.uuid}/chart`}>
              {t('openChart', 'Open chart')}
            </ConfigurableLink>
          </>
        ) : null}
      </footer>
    </section>
  );
};

const DemographicValue: React.FC<{ field: DemographicField; value: string }> = ({ field, value }) => {
  const { t } = useTranslation();

  if (!value) {
    return <span className={styles.noData}>{t('noData', 'No data')}</span>;
  }
  if (field === 'birthdate') {
    return <>{formatDate(parseDate(value), { noToday: true, time: false })}</>;
  }
  if (field === 'gender') {
    const genders = { M: t('male', 'Male'), F: t('female', 'Female'), O: t('other', 'Other') };
    return <>{genders[value as keyof typeof genders] ?? value}</>;
  }
  return <>{value}</>;
};

export default DyakuPatientComparison;
