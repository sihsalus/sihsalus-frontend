import { Button } from '@carbon/react';
import { Search } from '@carbon/react/icons';
import {
  launchWorkspace2,
  navigate,
  PageHeader,
  PageHeaderContent,
  PatientSearchPictogram,
  useConfig,
  type Workspace2DefinitionProps,
} from '@openmrs/esm-framework';
import React from 'react';
import { useTranslation } from 'react-i18next';

import type { ConfigObject } from './config-schema';
import styles from './home.scss';

const Home: React.FC = () => {
  const { t } = useTranslation();
  const { forms } = useConfig<ConfigObject>();

  const lists = [
    {
      title: t('recordedInScreenings', 'Recorded in the page Screenings'),
      forms: forms.filter(({ listedOnly }) => !listedOnly),
    },
    {
      title: t('recordedInProgrammes', 'Recorded in the programme of the patient and shown in Screenings'),
      forms: forms.filter(({ listedOnly }) => listedOnly),
    },
  ].filter((list) => list.forms.length > 0);

  const launchPatientSearch = () =>
    launchWorkspace2(
      'tamizajes-patient-search-workspace',
      {
        initialQuery: '',
        onPatientSelected(
          patientUuid: string,
          _patient: fhir.Patient,
          _launchChildWorkspace: Workspace2DefinitionProps['launchChildWorkspace'],
          closeWorkspace: Workspace2DefinitionProps['closeWorkspace'],
        ) {
          closeWorkspace();
          navigate({
            to: `${globalThis.getOpenmrsSpaBase()}patient/${patientUuid}/chart/tamizajes`,
          });
        },
        workspaceTitle: t('selectPatientForScreening', 'Select patient to review screenings'),
      },
      {},
    );

  return (
    <main className="omrs-main-content">
      <PageHeader>
        <PageHeaderContent title={t('tamizajes', 'Screenings')} illustration={<PatientSearchPictogram />} />
      </PageHeader>
      <section className={styles.container}>
        <p className={styles.description}>
          {t(
            'screeningsDescription',
            'Search for a patient to read the screenings recorded in their chart or to record another one.',
          )}
        </p>
        <Button kind="primary" renderIcon={Search} onClick={launchPatientSearch}>
          {t('searchPatient', 'Search patient')}
        </Button>
        <div className={styles.lists}>
          {lists.map((list) => (
            <section key={list.title} className={styles.list}>
              <h2>{list.title}</h2>
              <ul>
                {list.forms.map(({ formUuid, title }) => (
                  <li key={formUuid}>{title}</li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </section>
    </main>
  );
};

export default Home;
