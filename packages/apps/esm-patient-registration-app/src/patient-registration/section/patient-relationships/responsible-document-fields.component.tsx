import { Button, Layer, Select, SelectItem, TextInput } from '@carbon/react';
import { useDebounce } from '@openmrs/esm-framework';
import { formatPersonName } from '@openmrs/esm-utils';
import { useTranslation } from 'react-i18next';
import useSWR from 'swr';

import { moduleName } from '../../../constants';
import {
  documentTypeConceptUuids,
  getDocumentTypeDefinitionByConcept,
  isValidDocumentNumber,
  normalizeDocumentNumber,
} from '../../identity/identity-documents';
import type { PersonSearchResult } from '../../patient-registration.resource';
import styles from './relationships.scss';
import {
  getResponsibleDocumentNumber,
  getResponsibleDocumentRule,
  type ResponsiblePersonFormValues,
} from './responsible-person.utils';

type ResponsibleDocument = Pick<ResponsiblePersonFormValues, 'documentNumber' | 'documentTypeConceptUuid'>;

interface ResponsibleDocumentFieldsProps {
  document: ResponsibleDocument;
  idPrefix: string;
  invalidText?: string;
  isRequired: boolean;
  onBlur: () => void;
  onChange: (document: ResponsibleDocument) => void;
  onUsePerson: (person: PersonSearchResult) => void;
  searchPerson: (query: string) => Promise<Array<PersonSearchResult>>;
}

const searchDelay = 400;
/** Documents from other countries have no fixed length: shorter numbers are still being typed. */
const minimumSearchLength = 5;

function sanitizeDocumentNumber(value: string, documentTypeConceptUuid?: string) {
  return (
    getResponsibleDocumentRule(documentTypeConceptUuid)?.sanitize(value) ??
    normalizeDocumentNumber(value, getDocumentTypeDefinitionByConcept(documentTypeConceptUuid))
  );
}

function isSameDocument(person: PersonSearchResult, document: ResponsibleDocument) {
  return (
    person.documentNumber?.toUpperCase() === getResponsibleDocumentNumber(document).toUpperCase() &&
    (!person.documentTypeConceptUuid || person.documentTypeConceptUuid === document.documentTypeConceptUuid)
  );
}

/**
 * Document of the person who answers for the patient (NTS 139-MINSA, 4.2.1 and 5.2.2). It also finds
 * them when they are already registered, so that a mother is not created again with each child.
 */
export const ResponsibleDocumentFields: React.FC<ResponsibleDocumentFieldsProps> = ({
  document,
  idPrefix,
  invalidText,
  isRequired,
  onBlur,
  onChange,
  onUsePerson,
  searchPerson,
}) => {
  const { t } = useTranslation(moduleName);
  const { documentTypeConceptUuid, documentNumber = '' } = document;

  /*
    Errors of this field that are translated by their key. Do not remove this comment:
    t('responsibleDocumentRequired', 'Enter the number or choose "No document"')
    t('responsibleDocumentIsFromPatient', 'This is the document of the patient')
  */
  const isUndocumented = documentTypeConceptUuid === documentTypeConceptUuids.undocumented;
  const rule = getResponsibleDocumentRule(documentTypeConceptUuid);
  const completeNumber = getResponsibleDocumentNumber(document);
  const canSearch =
    completeNumber.length >= minimumSearchLength &&
    isValidDocumentNumber(completeNumber, getDocumentTypeDefinitionByConcept(documentTypeConceptUuid));
  const searchedNumber = useDebounce(canSearch ? completeNumber : '', searchDelay);
  // Without an answer the person can still be registered, so a failed search is not reported here.
  const { data: people } = useSWR(searchedNumber ? ['responsible-person-document', searchedNumber] : null, () =>
    searchPerson(searchedNumber),
  );
  const registeredPerson = canSearch ? people?.find((person) => isSameDocument(person, document)) : undefined;

  const handleTypeChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    const nextType = event.target.value;
    // The number survives only when the new document is written the same way.
    const keepsNumber = sanitizeDocumentNumber(documentNumber, nextType) === documentNumber;
    onChange({ documentTypeConceptUuid: nextType, documentNumber: keepsNumber ? documentNumber : '' });
  };

  return (
    <>
      <Layer>
        <Select
          id={`${idPrefix}.documentType`}
          labelText={t('documentTypeLabel', 'Document type')}
          value={documentTypeConceptUuid}
          onChange={handleTypeChange}
        >
          <SelectItem
            value={documentTypeConceptUuids.dni}
            text={t('documentTypeDni', 'DNI (Peruvian identity card)')}
          />
          <SelectItem
            value={documentTypeConceptUuids.foreignResidentCard}
            text={t('documentTypeCe', 'CE (foreign resident card)')}
          />
          <SelectItem value={documentTypeConceptUuids.passport} text={t('documentTypePassport', 'PASS (passport)')} />
          <SelectItem
            value={documentTypeConceptUuids.foreignIdentityDocument}
            text={t('documentTypeForeignCard', 'Identity card from another country')}
          />
          <SelectItem value={documentTypeConceptUuids.undocumented} text={t('documentTypeNone', 'No document')} />
        </Select>
      </Layer>
      {isUndocumented ? null : (
        <div>
          <Layer>
            <TextInput
              id={`${idPrefix}.documentNumber`}
              labelText={
                isRequired
                  ? t('responsibleDocumentNumber', 'Document number')
                  : `${t('responsibleDocumentNumber', 'Document number')} (${t('optional', 'optional')})`
              }
              value={documentNumber}
              inputMode={rule?.inputMode}
              maxLength={rule?.maxLength ?? 20}
              onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
                onChange({
                  documentTypeConceptUuid,
                  documentNumber: sanitizeDocumentNumber(event.target.value, documentTypeConceptUuid),
                })
              }
              onBlur={onBlur}
              invalid={!!invalidText}
              invalidText={invalidText}
              required={isRequired}
            />
          </Layer>
          <div className={registeredPerson ? styles.registeredPerson : undefined}>
            <p role="status">
              {registeredPerson
                ? t('responsibleAlreadyRegistered', 'This document already belongs to {{personName}}.', {
                    personName: formatPersonName(registeredPerson.display),
                  })
                : null}
            </p>
            {registeredPerson ? (
              <Button type="button" kind="tertiary" size="sm" onClick={() => onUsePerson(registeredPerson)}>
                {t('useRegisteredPerson', 'Use this person')}
              </Button>
            ) : null}
          </div>
        </div>
      )}
    </>
  );
};
