import { useConfig } from '@openmrs/esm-framework';
import { calculatePatientAge } from '@openmrs/esm-utils';
import { useContext, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { type RegistrationConfig } from '../../config-schema';
import { moduleName } from '../../constants';
import { Field } from '../field/field.component';
import { PatientRegistrationContext } from '../patient-registration-context';
import { getEffectiveRegistrationConfig } from '../peru-registration-config';
import { getPatientBirthdateParts } from '../validation/patient-registration-validation';
import { GenericSection, type GenericSectionProps } from './generic-section.component';
import styles from './section.scss';

/** NTS 139-MINSA does not ask for these in the medical record of a child (0 to 11 years). */
const fieldsNotAskedForChildren = ['civilStatus', 'occupation', 'religion'];
const childAgeLimit = 12;

/** Keeps in sight what applies to the age of the patient. The rest stays one click away, never hidden with data. */
export const FiliationSection = ({ sectionDefinition }: GenericSectionProps) => {
  const { t } = useTranslation(moduleName);
  const { fieldDefinitions } = getEffectiveRegistrationConfig(useConfig<RegistrationConfig>());
  const { values } = useContext(PatientRegistrationContext);
  const [isExpanded, setIsExpanded] = useState(false);
  const birthdate = values.birthdate ? getPatientBirthdateParts(values.birthdate) : null;
  const patientAge = birthdate ? calculatePatientAge(birthdate) : null;
  const foldedFields =
    patientAge != null && patientAge < childAgeLimit
      ? sectionDefinition.fields.filter((field) => fieldsNotAskedForChildren.includes(field))
      : [];

  if (!foldedFields.length) {
    return <GenericSection sectionDefinition={sectionDefinition} />;
  }

  const hasFoldedData = fieldDefinitions.some(
    ({ id, uuid }) => foldedFields.includes(id) && !!values.attributes?.[uuid],
  );

  return (
    <>
      <GenericSection
        sectionDefinition={{
          ...sectionDefinition,
          fields: sectionDefinition.fields.filter((field) => !foldedFields.includes(field)),
        }}
      />
      <details
        className={styles.moreFields}
        open={isExpanded || hasFoldedData}
        onToggle={(event) => setIsExpanded(event.currentTarget.open)}
      >
        <summary>{t('fieldsNotAskedForChildren', 'Marital status, occupation and religion')}</summary>
        <div className={styles.formSection}>
          {foldedFields.map((name) => (
            <Field key={name} name={name} />
          ))}
        </div>
      </details>
    </>
  );
};
