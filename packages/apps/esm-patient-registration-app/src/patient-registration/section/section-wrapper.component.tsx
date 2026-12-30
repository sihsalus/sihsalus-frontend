import { Tile } from '@carbon/react';
import { useConfig, useFeatureFlag } from '@openmrs/esm-framework';
import classNames from 'classnames';
import { getIn, useFormikContext } from 'formik';
import { useTranslation } from 'react-i18next';

import { type RegistrationConfig, type SectionDefinition } from '../../config-schema';
import { externalIdentityLookupsFlag, moduleName } from '../../constants';
import { type FormValues } from '../patient-registration.types';
import { getEffectiveRegistrationConfig } from '../peru-registration-config';
import { useRegistrationProgress } from '../registration-progress.component';
import { hasResponsibleRelationship, isMinorPatient } from '../validation/patient-registration-validation';
import { Section } from './section.component';
import styles from './section.scss';

export interface SectionWrapperProps {
  sectionDefinition: SectionDefinition;
  index: number;
}

export const SectionWrapper = ({ sectionDefinition, index }: SectionWrapperProps) => {
  const { t } = useTranslation(moduleName);
  const { errors, touched, values } = useFormikContext<FormValues>();
  const configuredConfig = useConfig<RegistrationConfig>();
  const config = configuredConfig?.sections ? getEffectiveRegistrationConfig(configuredConfig) : configuredConfig;
  const externalLookupsEnabled = useFeatureFlag(externalIdentityLookupsFlag);
  const isOptional = useRegistrationProgress()?.sections[sectionDefinition.id]?.isRequired === false;
  const isIdentityLookupSection = sectionDefinition.id === 'identityLookup';
  const isResponsiblePersonSection = sectionDefinition.id === 'responsiblePerson';
  const responsibleRelationshipRequired =
    isResponsiblePersonSection &&
    isMinorPatient(values) &&
    !hasResponsibleRelationship(
      values.relationships,
      config?.relationshipOptions?.minorResponsibleRelationshipTypes ?? [],
    );
  const responsibleRelationshipError =
    responsibleRelationshipRequired && Boolean(getIn(touched, 'relationships') && getIn(errors, 'relationships'));

  /*
   * This comment exists to provide translation keys for the default section names.
   *
   * DO NOT REMOVE THESE UNLESS A DEFAULT SECTION IS REMOVED
   * t('demographicsSection', 'Basic Info')
   * t('contactSection', 'Residence, birthplace and contact')
   * t('deathSection', 'Death Info')
   * t('relationshipsSection', 'Relationships')
   */
  return (
    <div
      aria-invalid={responsibleRelationshipError || undefined}
      className={classNames(styles.sectionAnchor, {
        [styles.sectionHasError]: responsibleRelationshipError,
      })}
      data-registration-section
      id={sectionDefinition.id}
    >
      <div className={styles.sectionHeader}>
        <h3 className={styles.productiveHeading02} tabIndex={-1}>
          {index + 1}. {t(`${sectionDefinition.id}Section`, sectionDefinition.name)}
        </h3>
        {isOptional ? <span className={styles.sectionNote}>{t('optionalSection', 'Optional')}</span> : null}
      </div>
      {isIdentityLookupSection ? (
        <p className={styles.sectionNote}>
          {externalLookupsEnabled
            ? t(
                'identityLookupSectionReniecHelp',
                'Start with the document. It checks whether the patient is already registered, and you can look up RENIEC.',
              )
            : t(
                'identityLookupSectionHelp',
                'Start with the document. It checks whether the patient is already registered.',
              )}
        </p>
      ) : null}
      <div className={styles.sectionCard}>
        <Tile className={styles.sectionTile}>
          <Section sectionDefinition={sectionDefinition} />
        </Tile>
      </div>
    </div>
  );
};
