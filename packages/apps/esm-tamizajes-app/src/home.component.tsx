import { Button, Tag, Tile } from '@carbon/react';
import { ArrowRight, CheckmarkOutline, Pending, Search } from '@carbon/react/icons';
import {
  launchWorkspace2,
  navigate,
  PageHeader,
  PageHeaderContent,
  PatientSearchPictogram,
  type Workspace2DefinitionProps,
} from '@openmrs/esm-framework';
import React, { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import styles from './home.scss';

const screeningDomains = [
  {
    key: 'vih',
    titleKey: 'hivScreeningTitle',
    titleDefault: 'Tamizaje VIH',
    descriptionKey: 'hivScreeningDescription',
    descriptionDefault:
      'Revisión de tamizaje, prueba inicial y resultados HTS registrados en la historia del paciente.',
    enabled: true,
  },
  {
    key: 'tb',
    titleKey: 'tbScreeningTitle',
    titleDefault: 'Tamizaje TB',
    descriptionKey: 'tbScreeningDescription',
    descriptionDefault: 'Evaluación inicial de signos, síntomas y criterios de descarte o derivación por tuberculosis.',
    enabled: false,
  },
  {
    key: 'cardiometabolic',
    titleKey: 'cardiometabolicScreeningTitle',
    titleDefault: 'Diabetes / riesgo cardiovascular',
    descriptionKey: 'cardiometabolicScreeningDescription',
    descriptionDefault: 'Tamizaje de diabetes, hipertensión y riesgo cardiovascular para identificación temprana.',
    enabled: false,
  },
  {
    key: 'mental-health',
    titleKey: 'mentalHealthScreeningTitle',
    titleDefault: 'Salud mental',
    descriptionKey: 'mentalHealthScreeningDescription',
    descriptionDefault: 'Tamizajes breves de salud mental y factores psicosociales para derivación o seguimiento.',
    enabled: false,
  },
];

const Home: React.FC = () => {
  const { t } = useTranslation();

  const launchPatientSearch = useCallback(() => {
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
        workspaceTitle: t('selectPatientForScreening', 'Seleccionar paciente para revisar tamizajes'),
      },
      {},
    );
  }, [t]);

  return (
    <main className="omrs-main-content">
      <PageHeader>
        <PageHeaderContent title={t('tamizajes', 'Tamizajes')} illustration={<PatientSearchPictogram />} />
        <Button kind="primary" renderIcon={Search} onClick={launchPatientSearch}>
          {t('searchPatient', 'Buscar paciente')}
        </Button>
      </PageHeader>
      <section className={styles.container}>
        <h2 className={styles.title}>{t('screeningWorklistTitle', 'Tamizajes transversales')}</h2>
        <p className={styles.description}>
          {t(
            'screeningWorklistDescription',
            'Busque un paciente para revisar los tamizajes registrados en su historia clínica.',
          )}
        </p>
        <ul className={styles.grid}>
          {screeningDomains.map((domain) => (
            <li key={domain.key}>
              <Tile className={styles.tile}>
                {domain.enabled ? (
                  <Tag type="green" size="md" renderIcon={CheckmarkOutline}>
                    {t('available', 'Disponible')}
                  </Tag>
                ) : (
                  <Tag type="gray" size="md" renderIcon={Pending}>
                    {t('planned', 'Planificado')}
                  </Tag>
                )}
                <h3>{t(domain.titleKey, domain.titleDefault)}</h3>
                <p>{t(domain.descriptionKey, domain.descriptionDefault)}</p>
                {domain.enabled ? (
                  <Button
                    className={styles.tileAction}
                    kind="ghost"
                    size="md"
                    renderIcon={ArrowRight}
                    onClick={launchPatientSearch}
                  >
                    {t('selectPatientAndReview', 'Seleccionar paciente y revisar')}
                  </Button>
                ) : null}
              </Tile>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
};

export default Home;
