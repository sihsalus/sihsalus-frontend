import { useConfig } from '@openmrs/esm-framework';
import { useCallback, useContext } from 'react';

import { type RegistrationConfig } from '../../../config-schema';
import { ResourcesContext } from '../../../offline.resources';
import type { FormValues, PatientIdentifierType } from '../../patient-registration.types';
import { PatientRegistrationContext } from '../../patient-registration-context';
import { getEffectiveRegistrationConfig } from '../../peru-registration-config';
import { isUnidentifiedPatient } from '../../validation/patient-registration-validation';
import {
  countIdentityDocumentIdentifiers,
  getIdentityStatusAttributes,
  removeIdentityDocuments,
  replaceMainIdentityDocument,
  usesPeruIdentityDocuments,
} from './identifier-utils';

/** Value of the document selector for a patient who has no identity document. */
export const undocumentedOption = 'undocumented';

/**
 * Single way to change the identity documents of the form: the person attributes that describe
 * them ("Sin documento", identification status) always change together with the identifiers.
 */
export function useIdentityDocuments() {
  const config = getEffectiveRegistrationConfig(useConfig<RegistrationConfig>());
  const resources = useContext(ResourcesContext);
  const {
    identifierTypes: formIdentifierTypes,
    initialFormValues,
    setFieldValue,
    values,
  } = useContext(PatientRegistrationContext);
  const identifierTypes: Array<PatientIdentifierType> = resources?.identifierTypes ?? formIdentifierTypes ?? [];
  const isCurrentlyUnidentified = isUnidentifiedPatient(values, config);

  const saveIdentifiers = useCallback(
    (identifiers: FormValues['identifiers'], isUnidentified = isCurrentlyUnidentified) => {
      if (usesPeruIdentityDocuments(identifierTypes)) {
        const changes = getIdentityStatusAttributes({
          attributes: values?.attributes,
          initialAttributes: initialFormValues?.attributes,
          hasIdentityDocument: countIdentityDocumentIdentifiers(identifiers, identifierTypes) > 0,
          isUnidentified,
        });
        Object.entries(changes).forEach(([attributeTypeUuid, value]) => {
          setFieldValue(`attributes.${attributeTypeUuid}`, value, false);
        });
      }

      // Last, so the validation it triggers already sees the attributes above.
      setFieldValue('identifiers', identifiers);
    },
    [identifierTypes, initialFormValues?.attributes, isCurrentlyUnidentified, setFieldValue, values?.attributes],
  );

  const selectDocumentType = useCallback(
    (documentType: string, isUnidentified = isCurrentlyUnidentified) => {
      const identifiers = values?.identifiers ?? {};
      const nextType = identifierTypes.find((identifierType) => identifierType.uuid === documentType);

      if (documentType === undocumentedOption) {
        saveIdentifiers(removeIdentityDocuments(identifiers, identifierTypes), isUnidentified);
      } else if (nextType) {
        saveIdentifiers(replaceMainIdentityDocument(identifiers, nextType, identifierTypes), isUnidentified);
      }
    },
    [identifierTypes, isCurrentlyUnidentified, saveIdentifiers, values?.identifiers],
  );

  return { identifierTypes, saveIdentifiers, selectDocumentType };
}
