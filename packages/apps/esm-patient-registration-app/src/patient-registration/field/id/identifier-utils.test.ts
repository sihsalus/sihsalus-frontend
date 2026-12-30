import {
  admissionIdentificationStatusConceptUuids as admissionStatus,
  admissionIdentificationStatusAttributeTypeUuid as admissionStatusAttribute,
  personDocumentTypeAttributeTypeUuid as documentTypeAttribute,
  documentTypeConceptUuids,
  identityVerificationStatusConceptUuids,
  impersonalInformantConceptUuids,
  admissionInformantAttributeTypeUuid as informantAttribute,
  personIdentityVerificationSourceAttributeTypeUuid as verificationSourceAttribute,
  personIdentityVerificationStatusAttributeTypeUuid as verificationStatusAttribute,
} from '../../identity/identity-documents';
import type { PatientIdentifierType } from '../../patient-registration.types';
import {
  peruCarnetExtranjeriaPatientIdentifierTypeUuid,
  peruCnvPatientIdentifierTypeUuid,
  peruDniPatientIdentifierTypeUuid,
  peruMedicalRecordPatientIdentifierTypeUuid,
  peruOtherPatientIdentifierTypeUuid,
} from '../../peru-registration-config';
import {
  getIdentityStatusAttributes,
  getSelectableDocumentTypes,
  initializeIdentifier,
  removeIdentityDocuments,
  replaceMainIdentityDocument,
} from './identifier-utils';

function buildType(
  uuid: string,
  name: string,
  fieldName: string,
  overrides: Partial<PatientIdentifierType> = {},
): PatientIdentifierType {
  return {
    uuid,
    name,
    fieldName,
    format: '',
    identifierSources: [],
    isPrimary: false,
    required: false,
    uniquenessBehavior: 'UNIQUE',
    ...overrides,
  };
}

const medicalRecordType = buildType(peruMedicalRecordPatientIdentifierTypeUuid, 'N° Historia Clínica', 'hc', {
  isPrimary: true,
  required: true,
});
const dniType = buildType(peruDniPatientIdentifierTypeUuid, 'DNI', 'dni');
const ceType = buildType(peruCarnetExtranjeriaPatientIdentifierTypeUuid, 'CE', 'ce');
const cnvType = buildType(peruCnvPatientIdentifierTypeUuid, 'CNV', 'cnv');
const otherType = buildType(peruOtherPatientIdentifierTypeUuid, 'OTROS', 'otros');
const identifierTypes = [medicalRecordType, dniType, ceType, cnvType, otherType];

const medicalRecord = initializeIdentifier(medicalRecordType, { identifierValue: 'auto-generated' });
const withDni = (identifierValue: string) => ({
  hc: medicalRecord,
  dni: initializeIdentifier(dniType, { identifierValue }),
});

describe('replaceMainIdentityDocument', () => {
  it('replaces the document, keeps the medical record number and what was typed when it is still valid', () => {
    const identifiers = replaceMainIdentityDocument(withDni('00123456'), ceType, identifierTypes);

    expect(Object.keys(identifiers)).toEqual(['ce', 'hc']);
    expect(identifiers.ce).toMatchObject({
      identifierTypeUuid: peruCarnetExtranjeriaPatientIdentifierTypeUuid,
      identifierValue: '00123456',
    });
    expect(identifiers.hc).toBe(medicalRecord);
  });

  it('does not turn the number of a document into a different number of another one', () => {
    const identifiers = replaceMainIdentityDocument(
      { hc: medicalRecord, ce: initializeIdentifier(ceType, { identifierValue: 'AB12345678' }) },
      dniType,
      identifierTypes,
    );

    expect(identifiers.dni.identifierValue).toBe('');
    expect(identifiers).not.toHaveProperty('ce');
  });
});

describe('removeIdentityDocuments', () => {
  it('leaves only the medical record number', () => {
    expect(removeIdentityDocuments(withDni('12345678'), identifierTypes)).toEqual({ hc: medicalRecord });
  });
});

describe('getSelectableDocumentTypes', () => {
  it('lists identity documents in a fixed order, without the medical record number', () => {
    expect(getSelectableDocumentTypes([...identifierTypes].reverse()).map(({ name }) => name)).toEqual([
      'DNI',
      'CNV',
      'CE',
    ]);
  });

  it('offers other documents only when allowed and never the hidden ones', () => {
    expect(
      getSelectableDocumentTypes(identifierTypes, {
        hiddenTypeUuids: [peruCnvPatientIdentifierTypeUuid],
        allowOther: true,
      }).map(({ name }) => name),
    ).toEqual(['DNI', 'CE', 'OTROS']);
  });
});

describe('getIdentityStatusAttributes', () => {
  const undocumentedAttributes = {
    [documentTypeAttribute]: documentTypeConceptUuids.undocumented,
    [verificationStatusAttribute]: identityVerificationStatusConceptUuids.undocumented,
  };

  it('flags the identity of a known patient without a document as incomplete', () => {
    expect(getIdentityStatusAttributes({ attributes: {}, hasIdentityDocument: false, isUnidentified: false })).toEqual({
      ...undocumentedAttributes,
      [admissionStatusAttribute]: admissionStatus.partial,
    });
  });

  it('flags a patient whose name is not known as unidentified, with or without a document', () => {
    expect(getIdentityStatusAttributes({ attributes: {}, hasIdentityDocument: false, isUnidentified: true })).toEqual({
      ...undocumentedAttributes,
      [admissionStatusAttribute]: admissionStatus.pending,
    });
    expect(getIdentityStatusAttributes({ attributes: {}, hasIdentityDocument: true, isUnidentified: true })).toEqual({
      [admissionStatusAttribute]: admissionStatus.pending,
    });
  });

  it('drops the RENIEC verification together with the document it belonged to', () => {
    expect(
      getIdentityStatusAttributes({
        attributes: { [verificationSourceAttribute]: 'reniec-concept' },
        hasIdentityDocument: false,
        isUnidentified: false,
      }),
    ).toMatchObject({ [verificationSourceAttribute]: '' });
  });

  it('forgets who brought the patient when the name is known, unless it was already saved', () => {
    const attributes = { [informantAttribute]: impersonalInformantConceptUuids.police };
    const knownPatient = { attributes, hasIdentityDocument: true, isUnidentified: false };

    expect(getIdentityStatusAttributes(knownPatient)).toMatchObject({ [informantAttribute]: '' });
    expect(getIdentityStatusAttributes({ ...knownPatient, initialAttributes: attributes })).not.toHaveProperty(
      informantAttribute,
    );
    expect(getIdentityStatusAttributes({ ...knownPatient, isUnidentified: true })).not.toHaveProperty(
      informantAttribute,
    );
  });

  it('undoes the marks when the document is chosen again before saving', () => {
    expect(
      getIdentityStatusAttributes({
        attributes: { ...undocumentedAttributes, [admissionStatusAttribute]: admissionStatus.partial },
        hasIdentityDocument: true,
        isUnidentified: false,
      }),
    ).toEqual({
      [documentTypeAttribute]: '',
      [verificationStatusAttribute]: '',
      [admissionStatusAttribute]: '',
    });
  });

  it('confirms the identity of a saved patient once the document is presented', () => {
    const attributes = { ...undocumentedAttributes, [admissionStatusAttribute]: admissionStatus.partial };

    expect(
      getIdentityStatusAttributes({
        attributes,
        initialAttributes: attributes,
        hasIdentityDocument: true,
        isUnidentified: false,
      }),
    ).toMatchObject({ [admissionStatusAttribute]: admissionStatus.confirmed });
  });

  it('changes nothing for a patient registered with a document', () => {
    expect(getIdentityStatusAttributes({ attributes: {}, hasIdentityDocument: true, isUnidentified: false })).toEqual(
      {},
    );
  });
});
