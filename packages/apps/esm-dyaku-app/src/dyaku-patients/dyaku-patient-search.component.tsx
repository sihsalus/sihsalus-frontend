import { Button, InlineLoading, InlineNotification, RadioButton, RadioButtonGroup, TextInput } from '@carbon/react';
import { Renew, Search } from '@carbon/react/icons';
import { ConfigurableLink, ExtensionSlot, formatDate, parseDate } from '@openmrs/esm-framework';
import React, { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { readMinsaDemographics } from './demographics';
import DyakuPatientComparison from './dyaku-patient-comparison.component';
import { getDyakuProblem, isPeruvianDni, useDyakuPatients, useLocalPatient } from './dyaku-patients.resource';
import styles from './dyaku-patients.scss';
import type { DyakuPatient } from './dyaku-patients.types';

const DyakuPatientSearch: React.FC = () => {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState('');
  const [isInvalid, setIsInvalid] = useState(false);
  const [search, setSearch] = useState<{ dni: string; attempt: number }>();

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const dni = value.trim();
    if (!isPeruvianDni(dni)) {
      setIsInvalid(true);
      setSearch(undefined);
      inputRef.current?.focus();
      return;
    }
    setIsInvalid(false);
    setSearch((previous) => ({ dni, attempt: (previous?.attempt ?? 0) + 1 }));
  };

  return (
    <main className={`omrs-main-content ${styles.page}`}>
      <ExtensionSlot name="breadcrumbs-slot" />
      <h1 className={styles.title}>{t('minsaPatients', 'Patients at MINSA')}</h1>
      <p className={styles.subtitle}>
        {t('minsaPatientsSubtitle', 'Search by DNI in Dyaku, the MINSA server, and compare with SIH.SALUS.')}
      </p>

      <form className={styles.searchForm} noValidate onSubmit={handleSubmit} role="search">
        <TextInput
          autoComplete="off"
          className={styles.dniInput}
          helperText={t('dniHelper', '8 digits')}
          id="dyaku-dni"
          inputMode="numeric"
          invalid={isInvalid}
          invalidText={t('dniInvalid', 'Enter the 8 digits of the DNI')}
          labelText={t('dni', 'DNI')}
          onChange={(event) => {
            setValue(event.target.value);
            setIsInvalid(false);
          }}
          ref={inputRef}
          value={value}
        />
        <Button className={styles.searchButton} renderIcon={Search} size="md" type="submit">
          {t('search', 'Search')}
        </Button>
      </form>

      {search ? <DyakuSearchResults dni={search.dni} key={search.attempt} /> : null}
    </main>
  );
};

const DyakuSearchResults: React.FC<{ dni: string }> = ({ dni }) => {
  const { t } = useTranslation();
  const { patients, hasOnlyOtherDocuments, error, isLoading, mutate } = useDyakuPatients(dni);
  const local = useLocalPatient(dni);
  const [selectedId, setSelectedId] = useState<string>();
  const patient = patients.find(({ id }) => id === selectedId) ?? patients[0];

  if (isLoading || local.isLoading) {
    return <InlineLoading className={styles.loading} description={t('searching', 'Searching…')} />;
  }

  if (error) {
    return (
      <div className={styles.notice}>
        <InlineNotification
          hideCloseButton
          kind="error"
          lowContrast
          subtitle={t('minsaQueryFailedHint', 'Check the connection and try again.')}
          title={t('minsaQueryFailed', 'MINSA did not answer')}
        />
        <Button kind="tertiary" onClick={() => mutate()} renderIcon={Renew} size="md">
          {t('retry', 'Try again')}
        </Button>
      </div>
    );
  }

  if (!patient) {
    return (
      <div className={styles.notice}>
        <InlineNotification
          hideCloseButton
          kind="info"
          lowContrast
          subtitle={
            hasOnlyOtherDocuments
              ? t('numberIsNotDni', 'It has records with that number, but none with a valid DNI.')
              : undefined
          }
          title={t('notFoundAtMinsa', 'MINSA has no patient with DNI {{dni}}', { dni })}
        />
        {local.error ? null : (
          <p>
            {local.localPatient ? (
              <ConfigurableLink
                className={styles.link}
                to={`\${openmrsSpaBase}/patient/${local.localPatient.uuid}/chart`}
              >
                {t('openChart', 'Open chart')}
              </ConfigurableLink>
            ) : (
              <ConfigurableLink className={styles.link} to="${openmrsSpaBase}/patient-registration">
                {t('goToRegistration', 'Go to patient registration')}
              </ConfigurableLink>
            )}
          </p>
        )}
      </div>
    );
  }

  return (
    <>
      {patients.length > 1 ? (
        <RadioButtonGroup
          className={styles.records}
          legendText={t('chooseRecord', 'MINSA has {{count}} records with this DNI. Choose one:', {
            count: patients.length,
          })}
          name="dyaku-record"
          onChange={(id) => setSelectedId(String(id))}
          orientation="vertical"
          valueSelected={patient.id}
        >
          {patients.map((record) => (
            <RadioButton
              id={`dyaku-record-${record.id}`}
              key={record.id}
              labelText={<RecordLabel patient={record} />}
              value={record.id}
            />
          ))}
        </RadioButtonGroup>
      ) : null}
      <DyakuPatientComparison
        dni={dni}
        key={patient.id}
        localPatient={local.localPatient}
        localProblem={local.error ? getDyakuProblem(local.error) : undefined}
        onReloadLocalPatient={() => local.mutate()}
        patient={patient}
      />
    </>
  );
};

/** Tells apart the records that several establishments sent for the same person. */
const RecordLabel: React.FC<{ patient: DyakuPatient }> = ({ patient }) => {
  const { t } = useTranslation();
  const { familyName, familyName2, givenNames, birthdate } = readMinsaDemographics(patient);
  const lastUpdated = patient.meta?.lastUpdated ? parseDate(patient.meta.lastUpdated) : null;

  return (
    <>
      {[familyName, familyName2, givenNames].filter(Boolean).join(' ') || t('noName', 'No name')}
      {birthdate ? ` · ${formatDate(parseDate(birthdate), { noToday: true, time: false })}` : null}
      {lastUpdated && Number.isFinite(lastUpdated.getTime())
        ? ` · ${t('updatedOn', 'updated {{date}}', { date: formatDate(lastUpdated, { noToday: true, time: false }) })}`
        : null}
    </>
  );
};

export default DyakuPatientSearch;
