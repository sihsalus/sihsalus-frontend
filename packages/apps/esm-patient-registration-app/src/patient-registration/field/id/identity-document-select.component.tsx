import { Layer, Select, SelectItem } from '@carbon/react';
import { useContext } from 'react';
import { useTranslation } from 'react-i18next';

import { moduleName } from '../../../constants';
import { ResourcesContext } from '../../../offline.resources';
import type { PatientIdentifierType } from '../../patient-registration.types';
import { PatientRegistrationContext } from '../../patient-registration-context';
import {
  peruCarnetExtranjeriaPatientIdentifierTypeUuid,
  peruCnvPatientIdentifierTypeUuid,
  peruDiePatientIdentifierTypeUuid,
  peruDniPatientIdentifierTypeUuid,
  peruOtherPatientIdentifierTypeUuid,
  peruPassportPatientIdentifierTypeUuid,
  peruTemporaryAffiliationPatientIdentifierTypeUuid,
} from '../../peru-registration-config';
import {
  getIdentityDocumentFieldNames,
  getSelectableDocumentTypes,
  isEmergencyIdentifierContext,
  isUndocumentedPatient,
} from './identifier-utils';
import { undocumentedOption, useIdentityDocuments } from './use-identity-documents';

interface IdentityDocumentSelectProps {
  hiddenTypeUuids: ReadonlyArray<string>;
}

/** Shows the document types in the page, so nobody has to open a panel to register without a DNI. */
export const IdentityDocumentSelect: React.FC<IdentityDocumentSelectProps> = ({ hiddenTypeUuids }) => {
  const { t } = useTranslation(moduleName);
  const { currentSession } = useContext(ResourcesContext);
  const { values } = useContext(PatientRegistrationContext);
  const { identifierTypes, selectDocumentType } = useIdentityDocuments();

  const [mainFieldName] = getIdentityDocumentFieldNames(values.identifiers, identifierTypes);
  const mainTypeUuid = values.identifiers?.[mainFieldName]?.identifierTypeUuid;
  const selectableTypes = getSelectableDocumentTypes(identifierTypes, {
    hiddenTypeUuids,
    allowOther:
      mainTypeUuid === peruOtherPatientIdentifierTypeUuid ||
      isEmergencyIdentifierContext(currentSession?.sessionLocation),
  });

  if (!selectableTypes.length) {
    return null;
  }

  const labels: Record<string, string> = {
    [peruDniPatientIdentifierTypeUuid]: t('documentTypeDni', 'DNI (Peruvian identity card)'),
    [peruCnvPatientIdentifierTypeUuid]: t('documentTypeCnv', 'CNV (live birth certificate)'),
    [peruCarnetExtranjeriaPatientIdentifierTypeUuid]: t('documentTypeCe', 'CE (foreign resident card)'),
    [peruPassportPatientIdentifierTypeUuid]: t('documentTypePassport', 'PASS (passport)'),
    [peruDiePatientIdentifierTypeUuid]: t('documentTypeForeignCard', 'Identity card from another country'),
    [peruTemporaryAffiliationPatientIdentifierTypeUuid]: t('documentTypeTemporarySis', 'Temporary SIS affiliation'),
  };

  return (
    <Layer>
      <Select
        id="patient-document-type"
        labelText={t('documentTypeLabel', 'Document type')}
        value={mainTypeUuid ?? (isUndocumentedPatient(values.attributes) ? undocumentedOption : '')}
        onChange={(event: React.ChangeEvent<HTMLSelectElement>) => selectDocumentType(event.target.value)}
      >
        {!mainTypeUuid && !isUndocumentedPatient(values.attributes) ? (
          <SelectItem value="" text={t('documentTypePlaceholder', 'Select the document')} disabled hidden />
        ) : null}
        {selectableTypes.map((identifierType: PatientIdentifierType) => (
          <SelectItem
            key={identifierType.uuid}
            value={identifierType.uuid}
            text={labels[identifierType.uuid] ?? identifierType.name}
          />
        ))}
        <SelectItem value={undocumentedOption} text={t('documentTypeNone', 'No document')} />
      </Select>
    </Layer>
  );
};
