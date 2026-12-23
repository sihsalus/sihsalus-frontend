import { Select, SelectItem } from '@carbon/react';
import { useConfig } from '@openmrs/esm-framework';
import { useContext } from 'react';
import { useTranslation } from 'react-i18next';

import { type RegistrationConfig } from '../../../config-schema';
import { moduleName } from '../../../constants';
import { usesPeruIdentityDocuments } from '../../field/id/identifier-utils';
import { useIdentityDocuments } from '../../field/id/use-identity-documents';
import {
  admissionInformantAttributeTypeUuid,
  impersonalInformantConceptUuids,
} from '../../identity/identity-documents';
import { PatientRegistrationContext } from '../../patient-registration-context';
import { getEffectiveRegistrationConfig } from '../../peru-registration-config';
import { hasImpersonalInformant, isUnidentifiedPatient } from '../../validation/patient-registration-validation';
import styles from './relationships.scss';

/**
 * Asks who brought a patient whose name is not known. The police or an ambulance answer for them without
 * being a relative, and someone who came alone has to be registered too.
 */
export const PatientInformant: React.FC = () => {
  const { t } = useTranslation(moduleName);
  const config = getEffectiveRegistrationConfig(useConfig<RegistrationConfig>());
  const { identifierTypes } = useIdentityDocuments();
  const { setFieldValue, values } = useContext(PatientRegistrationContext);

  if (!usesPeruIdentityDocuments(identifierTypes) || !isUnidentifiedPatient(values, config)) {
    return null;
  }

  const isImpersonal = hasImpersonalInformant(values, config);

  return (
    <div className={styles.informant}>
      <Select
        id="patient-informant"
        labelText={t('informantLabel', 'Who brought the patient?')}
        helperText={
          isImpersonal
            ? t('informantHelpText', 'The "Requires a responsible person" alert stays until a person is registered.')
            : undefined
        }
        value={isImpersonal ? values.attributes?.[admissionInformantAttributeTypeUuid] : ''}
        onChange={(event: React.ChangeEvent<HTMLSelectElement>) =>
          setFieldValue(`attributes.${admissionInformantAttributeTypeUuid}`, event.target.value)
        }
      >
        <SelectItem value="" text={t('informantRelative', 'A relative or companion (add them below)')} />
        <SelectItem
          value={impersonalInformantConceptUuids.police}
          text={t('informantPolice', 'National Police (PNP)')}
        />
        <SelectItem
          value={impersonalInformantConceptUuids.ambulance}
          text={t('informantAmbulance', 'SAMU or ambulance')}
        />
        <SelectItem
          value={impersonalInformantConceptUuids.healthStaff}
          text={t('informantHealthStaff', 'Health staff')}
        />
        <SelectItem
          value={impersonalInformantConceptUuids.institution}
          text={t('informantInstitution', 'Institution')}
        />
        <SelectItem
          value={impersonalInformantConceptUuids.prosecutor}
          text={t('informantProsecutor', "Public prosecutor's office")}
        />
        <SelectItem
          value={impersonalInformantConceptUuids.nobody}
          text={t('informantNobody', 'Nobody, arrived alone')}
        />
      </Select>
    </div>
  );
};
