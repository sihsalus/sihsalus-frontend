import { ContentSwitcher, Switch } from '@carbon/react';
import { ExtensionSlot, useConfig } from '@openmrs/esm-framework';
import { useField } from 'formik';
import { useCallback, useContext, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { type RegistrationConfig } from '../../../config-schema';
import { moduleName } from '../../../constants';
import { Input } from '../../input/basic-input/input/input.component';
import { patientFamilyNameMaxLength, patientGivenNameMaxLength } from '../../patient-name-limits';
import type { FormValues } from '../../patient-registration.types';
import { PatientRegistrationContext } from '../../patient-registration-context';
import { getEffectiveRegistrationConfig } from '../../peru-registration-config';
import { SectionLink } from '../../ui-components/section-link/section-link.component';
import { getUnidentifiedPatientMarker } from '../../validation/patient-registration-validation';
import styles from '../field.scss';
import { getIdentityDocumentFieldNames, isUndocumentedPatient } from '../id/identifier-utils';
import { undocumentedOption, useIdentityDocuments } from '../id/use-identity-documents';

type PatientNames = Pick<FormValues, 'givenName' | 'middleName' | 'familyName' | 'familyName2'>;

const emptyNames: PatientNames = { givenName: '', middleName: '', familyName: '', familyName2: '' };
const containsNoNumbers = /^([^0-9]*)$/;

function checkNumber(value: string) {
  if (!containsNoNumbers.test(value)) {
    return 'numberInNameDubious';
  }

  return undefined;
}

export const NameField = () => {
  const { t } = useTranslation(moduleName);
  const { setCapturePhotoProps, currentPhoto, setFieldValue, setFieldTouched, values } =
    useContext(PatientRegistrationContext);
  const { identifierTypes, saveIdentifiers, selectDocumentType } = useIdentityDocuments();
  const knownIdentity = useRef<{ names: PatientNames; documentTypeUuid?: string } | null>(null);
  const config = getEffectiveRegistrationConfig(useConfig<RegistrationConfig>());
  const {
    fieldConfigurations: {
      name: {
        displayCapturePhoto,
        allowUnidentifiedPatients,
        defaultUnknownGivenName,
        defaultUnknownFamilyName,
        defaultUnknownFamilyName2,
        displayMiddleName,
        displayReverseFieldOrder,
        requireFamilyName2,
      },
    },
  } = config;

  const unidentifiedMarker = getUnidentifiedPatientMarker(config);
  const unidentifiedFieldName = `attributes.${unidentifiedMarker.attributeTypeUuid}`;
  const [{ value: unidentifiedFieldValue }] = useField<string>(unidentifiedFieldName);
  const isPatientUnknown = unidentifiedFieldValue === unidentifiedMarker.value;

  const onCapturePhoto = useCallback(
    (dataUri: string, photoDateTime: string) => {
      if (setCapturePhotoProps) {
        setCapturePhotoProps({
          imageData: dataUri,
          dateTime: photoDateTime,
        });
        setFieldTouched('photo', true, false);
      }
    },
    [setCapturePhotoProps, setFieldTouched],
  );

  const onClearPhoto = useCallback(() => {
    setCapturePhotoProps?.(null);
    setFieldTouched('photo', true, false);
  }, [setCapturePhotoProps, setFieldTouched]);

  const setNames = (names: PatientNames) => {
    Object.entries(names).forEach(([field, name]) => {
      setFieldValue(field, name ?? '', false);
      setFieldTouched(field, false, false);
    });
  };

  // Both directions keep what was typed: tapping "No" by mistake must not cost the names.
  const toggleNameKnown = (option: { name?: string | number }) => {
    const [documentFieldName] = getIdentityDocumentFieldNames(values?.identifiers, identifierTypes);
    const document = values?.identifiers?.[documentFieldName];

    if (option.name === 'unknown') {
      knownIdentity.current = {
        names: {
          givenName: values?.givenName,
          middleName: values?.middleName,
          familyName: values?.familyName,
          familyName2: values?.familyName2,
        },
        documentTypeUuid: document?.identifierTypeUuid,
      };
      setNames({
        givenName: defaultUnknownGivenName,
        middleName: '',
        familyName: defaultUnknownFamilyName,
        familyName2: defaultUnknownFamilyName2,
      });
      setFieldValue(unidentifiedFieldName, unidentifiedMarker.value);
      if (document && !document.identifierValue?.trim()) {
        selectDocumentType(undocumentedOption, true);
      } else {
        saveIdentifiers(values?.identifiers, true);
      }
    } else {
      const previousDocumentTypeUuid = knownIdentity.current?.documentTypeUuid;

      setNames(knownIdentity.current?.names ?? emptyNames);
      setFieldValue(unidentifiedFieldName, '');
      if (previousDocumentTypeUuid && isUndocumentedPatient(values?.attributes)) {
        selectDocumentType(previousDocumentTypeUuid, false);
      } else {
        saveIdentifiers(values?.identifiers, false);
      }
    }
    setFieldTouched(unidentifiedFieldName, true, false);
  };

  const firstNameField = (
    <Input
      id="givenName"
      name="givenName"
      labelText={t('givenNameLabelText', 'First Name')}
      checkWarning={checkNumber}
      maxLength={patientGivenNameMaxLength}
      required
    />
  );

  const middleNameField = displayMiddleName && (
    <Input
      id="middleName"
      name="middleName"
      labelText={t('middleNameLabelText', 'Middle Name')}
      checkWarning={checkNumber}
      maxLength={patientGivenNameMaxLength}
    />
  );

  const familyNameField = (
    <Input
      id="familyName"
      name="familyName"
      labelText={t('familyNameLabelText', 'Family Name')}
      checkWarning={checkNumber}
      maxLength={patientFamilyNameMaxLength}
      required
    />
  );

  const familyName2Field = (
    <Input
      id="familyName2"
      name="familyName2"
      labelText={t('familyName2LabelText', 'Second Family Name')}
      checkWarning={checkNumber}
      maxLength={patientFamilyNameMaxLength}
      required={requireFamilyName2}
    />
  );

  return (
    <div className={styles.fullWidthInDesktopView}>
      <h4 className={styles.productiveHeading02Light}>{t('fullNameLabelText', 'Full Name')}</h4>
      <div className={styles.basicInfoNameLayout}>
        <div className={styles.nameInputsPanel}>
          {(allowUnidentifiedPatients || isPatientUnknown) && (
            <div className={styles.nameKnownToggle}>
              <div className={styles.dobContentSwitcherLabel}>
                <span className={styles.label01}>{t('patientNameKnown', "Patient's Name is Known?")}</span>
              </div>
              <ContentSwitcher
                className={styles.contentSwitcher}
                selectedIndex={isPatientUnknown ? 1 : 0}
                onChange={toggleNameKnown}
              >
                <Switch name="known" text={t('yes', 'Yes')} />
                <Switch name="unknown" text={t('no', 'No')} />
              </ContentSwitcher>
            </div>
          )}
          {isPatientUnknown ? (
            <p className={styles.fieldNote}>
              <SectionLink sectionId="responsiblePerson">
                {t('unidentifiedNeedsResponsible', 'Record the responsible person or institution')}
              </SectionLink>
            </p>
          ) : (
            <div className={styles.nameFieldsGrid}>
              {!displayReverseFieldOrder ? (
                <>
                  {firstNameField}
                  {middleNameField}
                  {familyNameField}
                  {familyName2Field}
                </>
              ) : (
                <>
                  {familyNameField}
                  {familyName2Field}
                  {middleNameField}
                  {firstNameField}
                </>
              )}
            </div>
          )}
        </div>
        {displayCapturePhoto && (
          <ExtensionSlot
            className={styles.photoExtension}
            name="capture-patient-photo-slot"
            state={{ onCapturePhoto, onClearPhoto, initialState: currentPhoto }}
          />
        )}
      </div>
    </div>
  );
};
