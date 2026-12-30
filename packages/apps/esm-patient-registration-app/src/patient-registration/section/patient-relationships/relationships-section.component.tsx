import {
  Button,
  Checkbox,
  ContentSwitcher,
  InlineNotification,
  Layer,
  NotificationActionButton,
  RadioButton,
  RadioButtonGroup,
  Select,
  SelectItem,
  SkeletonText,
  Switch,
  TextInput,
} from '@carbon/react';
import { TrashCan } from '@carbon/react/icons';
import { age, OpenmrsDatePicker, useConfig } from '@openmrs/esm-framework';
import {
  calculatePatientAge,
  calendarDateToLocalDate,
  formatPersonName,
  formatSentenceCase,
  getLocalCalendarDate,
  getOldestAllowedPatientBirthdate,
  MAX_PATIENT_AGE_YEARS,
  parsePatientBirthdate,
  shouldPreventPlainNumberKey,
  shouldPreventPlainNumberPaste,
} from '@openmrs/esm-utils';
import { FieldArray, Formik, useField, useFormikContext } from 'formik';
import React, { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type RegistrationConfig } from '../../../config-schema';
import { moduleName } from '../../../constants';
import { ResourcesContext } from '../../../offline.resources';
import { AddressComponent } from '../../field/address/address-field.component';
import fieldStyles from '../../field/field.scss';
import { usesPeruIdentityDocuments } from '../../field/id/identifier-utils';
import {
  documentTypeConceptUuids,
  getDocumentTypeDefinitionByConcept,
  isValidDocumentNumber,
  normalizeDocumentNumber,
} from '../../identity/identity-documents';
import { Autosuggest } from '../../input/custom-input/autosuggest/autosuggest.component';
import { patientFamilyNameMaxLength, patientGivenNameMaxLength } from '../../patient-name-limits';
import { fetchPerson, type PersonSearchResult } from '../../patient-registration.resource';
import { type FormValues, type RelationshipValue } from '../../patient-registration.types';
import { PatientRegistrationContext } from '../../patient-registration-context';
import { getEffectiveRegistrationConfig } from '../../peru-registration-config';
import {
  getMinimumResponsibleAge,
  getOnlyPossibleResponsibleIndex,
  hasMultipleFatherRelationships,
  hasMultipleMotherRelationships,
  hasMultiplePrimaryResponsiblePersons,
  hasRelatedPerson,
  hasResponsibleRelationship,
  hasResponsibleRelationshipWithUnknownAge,
  hasUnderageResponsibleRelationship,
  isMinorPatient,
  isUnderageResponsibleRelationship,
  needsResponsiblePerson,
} from '../../validation/patient-registration-validation';
import sectionStyles from '../section.scss';
import styles from './relationships.scss';
import { ResponsibleDocumentFields } from './responsible-document-fields.component';
import {
  getRelativeName,
  hasResponsiblePersonFormErrors,
  type ResponsiblePersonFormValues,
  type ResponsiblePersonValidationErrors,
  validateResponsiblePersonForm,
} from './responsible-person.utils';

interface RelationshipType {
  display: string;
  uuid: string;
  direction: string;
  weight?: number;
}

interface RelationshipViewProps {
  relationship: RelationshipValue;
  index: number;
  displayRelationshipTypes: RelationshipType[];
  showValidationErrors?: boolean;
  showMissingPersonSelectionError?: boolean;
  onPersonConfirmed: (index: number) => void;
  remove: <T>(index: number) => T;
}

type PersonEntryMode = 'create' | 'search';
type ResponsiblePersonField = keyof ResponsiblePersonFormValues;
type GenderOption = RegistrationConfig['fieldConfigurations']['gender'][number];

const defaultGenderOptions: Array<GenderOption> = [
  { value: 'male' },
  { value: 'female' },
  { value: 'other' },
  { value: 'unknown' },
];

const invalidMinorResponsibleRelationshipLabels = new Set(['child', 'grandchild', 'hijo', 'nieto']);
const nonFamilyRelationshipLabels = new Set([
  'acompanado',
  'acompanante',
  'accompanied person',
  'companion',
  'doctor',
  'paciente',
  'patient',
  'promotor de salud',
  'comunidad',
  'agente comunitario',
  'apu',
]);

const relationshipPriority: Record<string, number> = {
  madre: 10,
  mother: 10,
  padre: 20,
  father: 20,
  apoderado: 30,
  guardian: 30,
  esposa: 40,
  wife: 40,
  esposo: 41,
  husband: 41,
  pareja: 42,
  partner: 42,
  hija: 50,
  daughter: 50,
  hijo: 51,
  son: 51,
  hermana: 60,
  sister: 60,
  hermano: 61,
  brother: 61,
  abuela: 70,
  grandmother: 70,
  abuelo: 71,
  grandfather: 71,
  'aunt/uncle': 80,
  tia: 80,
  tio: 80,
  'niece/nephew': 90,
  sobrina: 90,
  sobrino: 90,
  otro: 1000,
  other: 1000,
};

const responsibleAgeInputConstraints = {
  integer: true,
  max: MAX_PATIENT_AGE_YEARS,
  min: 0,
  nonNegative: true,
};

const initialResponsiblePersonValues: ResponsiblePersonFormValues = {
  givenName: '',
  middleName: '',
  familyName: '',
  familyName2: '',
  gender: '',
  birthdate: '',
  birthdateEstimated: false,
  estimatedAge: '',
  phone: '',
  mobilePhone: '',
  address: {},
  relationshipType: '',
  documentTypeConceptUuid: documentTypeConceptUuids.dni,
  documentNumber: '',
};

function getRelationshipClientId() {
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `relationship-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function getRelationshipKey(relationship: RelationshipValue) {
  return (
    relationship.uuid ??
    relationship.clientId ??
    relationship.relatedPersonUuid ??
    `${relationship.action ?? 'relationship'}-${relationship.relationshipType ?? 'pending'}`
  );
}

function hasIncompleteRelationship(relationships: Array<RelationshipValue> | undefined) {
  return (
    relationships?.some(
      (relationship) =>
        relationship.action !== 'DELETE' && (!relationship.relationshipType || !hasRelatedPerson(relationship)),
    ) ?? false
  );
}

function isEmptyNewRelationship(relationship: RelationshipValue) {
  return (
    !relationship.uuid &&
    relationship.action === 'ADD' &&
    !relationship.relationshipType &&
    !relationship.relatedPersonUuid &&
    !relationship.newPerson
  );
}

function normalizeRelationshipLabel(label: string) {
  return label
    .trim()
    .toLocaleLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '');
}

function getRelationshipLabelKey(label: string) {
  const normalizedLabel = normalizeRelationshipLabel(label);

  if (['aunt/uncle', 'aunt / uncle', 'aunt or uncle', 'tia', 'tio', 'tio/a'].includes(normalizedLabel)) {
    return 'aunt-uncle';
  }

  if (
    ['niece', 'nephew', 'niece/nephew', 'nephew/niece', 'nephew / niece', 'sobrina', 'sobrino', 'sobrino/a'].includes(
      normalizedLabel,
    )
  ) {
    return 'niece-nephew';
  }

  return normalizedLabel;
}

function getUniqueRelationshipTypes(relationshipTypes: Array<RelationshipType>) {
  const labels = new Set<string>();

  return relationshipTypes.filter((relationshipType) => {
    const normalizedLabel = getRelationshipLabelKey(relationshipType.display);

    if (!normalizedLabel || labels.has(normalizedLabel)) {
      return false;
    }

    labels.add(normalizedLabel);
    return true;
  });
}

function getRelationshipPriority(relationshipType: RelationshipType) {
  if (typeof relationshipType.weight === 'number' && relationshipType.weight > 0) {
    return relationshipType.weight;
  }

  return relationshipPriority[normalizeRelationshipLabel(relationshipType.display)] ?? 500;
}

function getDisplayRelationshipTypes(
  relationshipTypes: Array<RelationshipType>,
  isMinor: boolean,
  companionRelationshipTypeUuid?: string,
) {
  const uniqueRelationshipTypes = getUniqueRelationshipTypes(relationshipTypes)
    .filter((relationshipType) => {
      const normalizedLabel = normalizeRelationshipLabel(relationshipType.display);
      return (
        relationshipType.uuid !== companionRelationshipTypeUuid &&
        !nonFamilyRelationshipLabels.has(normalizedLabel) &&
        !normalizedLabel.startsWith('patient (')
      );
    })
    .sort((first, second) => {
      const priorityDifference = getRelationshipPriority(first) - getRelationshipPriority(second);
      return priorityDifference || first.display.localeCompare(second.display, 'es');
    });

  if (!isMinor) {
    return uniqueRelationshipTypes;
  }

  return uniqueRelationshipTypes.filter(
    (relationshipType) =>
      !invalidMinorResponsibleRelationshipLabels.has(normalizeRelationshipLabel(relationshipType.display)),
  );
}

function getMinimumAgeText(t: ReturnType<typeof useTranslation>['t'], relationshipType: string) {
  return getMinimumResponsibleAge(relationshipType) < 18
    ? t('responsibleParentAgeTooLow', 'Check the age: a parent must be at least 10 years old')
    : t('responsiblePersonMustBeAdult', 'Responsible person must be an adult');
}

function getLocalizedRelationshipLabel(label: string, t: ReturnType<typeof useTranslation>['t']) {
  const normalizedLabel = normalizeRelationshipLabel(label);

  if (['aunt/uncle', 'aunt / uncle', 'aunt or uncle'].includes(normalizedLabel)) {
    return formatSentenceCase(t('relationshipAuntUncleLabel', 'Aunt/Uncle'));
  }

  if (['niece', 'nephew', 'niece/nephew', 'nephew/niece', 'nephew / niece'].includes(normalizedLabel)) {
    return formatSentenceCase(t('relationshipNephewNieceLabel', 'Niece/Nephew'));
  }

  return formatSentenceCase(label);
}

function getAgeFromBirthdate(birthdate?: string) {
  const parsedBirthdate = birthdate ? parsePatientBirthdate(birthdate) : null;
  return parsedBirthdate ? (calculatePatientAge(parsedBirthdate) ?? undefined) : undefined;
}

function preventInvalidResponsibleAgeKey(event: React.KeyboardEvent<HTMLInputElement>) {
  if (event.ctrlKey || event.metaKey || event.altKey) {
    return;
  }

  if (shouldPreventPlainNumberKey(event.key, responsibleAgeInputConstraints)) {
    event.preventDefault();
  }
}

function preventInvalidResponsibleAgePaste(event: React.ClipboardEvent<HTMLInputElement>) {
  if (shouldPreventPlainNumberPaste(event.clipboardData.getData('text'), responsibleAgeInputConstraints)) {
    event.preventDefault();
  }
}

function getPersonSearchResultAge(person?: PersonSearchResult | null) {
  if (!person) {
    return undefined;
  }

  const birthdate = person.person?.birthdate ?? person.birthdate;
  return birthdate ? getAgeFromBirthdate(birthdate) : (person.person?.age ?? person.age);
}

function getPersonSearchResultDisplay(person?: PersonSearchResult | null) {
  return formatPersonName(person?.person?.display ?? person?.display);
}

function getPersonSearchResultDescription(person: PersonSearchResult) {
  const birthdate = person.person?.birthdate ?? person.birthdate;
  return [birthdate ? age(birthdate) : null, person.documentNumber].filter(Boolean).join(' · ');
}

function sanitizePhoneInput(value: string, allowCountryCode = false) {
  const startsWithPlus = allowCountryCode && value.startsWith('+');
  const digits = value.replace(/\D/g, '');

  return `${startsWithPlus ? '+' : ''}${digits}`.slice(0, 20);
}

interface ResponsiblePersonAddressEditorProps {
  address: FormValues['address'] | string;
  idPrefix: string;
  onChange: (address: FormValues['address']) => void;
}

const ResponsiblePersonAddressFields: React.FC<Omit<ResponsiblePersonAddressEditorProps, 'address'>> = ({
  idPrefix,
  onChange,
}) => {
  const patientRegistrationContext = useContext(PatientRegistrationContext);
  const { setFieldTouched, setFieldValue, values } = useFormikContext<{ address: FormValues['address'] }>();

  useEffect(() => {
    onChange(values.address);
  }, [onChange, values.address]);

  const addressContext = useMemo(
    () => ({
      ...patientRegistrationContext,
      setFieldTouched,
      setFieldValue,
      values: { ...patientRegistrationContext.values, address: values.address },
    }),
    [patientRegistrationContext, setFieldTouched, setFieldValue, values.address],
  );

  return (
    <PatientRegistrationContext.Provider value={addressContext}>
      <AddressComponent forceOptionalFields idPrefix={idPrefix} />
    </PatientRegistrationContext.Provider>
  );
};

const ResponsiblePersonAddressEditor: React.FC<ResponsiblePersonAddressEditorProps> = ({
  address,
  idPrefix,
  onChange,
}) => {
  const initialAddress = useMemo<FormValues['address']>(
    () => (typeof address === 'string' ? (address.trim() ? { address4: address.trim() } : {}) : address),
    [address],
  );

  return (
    <Formik initialValues={{ address: initialAddress }} onSubmit={() => undefined}>
      <ResponsiblePersonAddressFields idPrefix={idPrefix} onChange={onChange} />
    </Formik>
  );
};

function sanitizeEstimatedAgeInput(value: string) {
  return value.replace(/\D/g, '').slice(0, 3);
}

const RelationshipView: React.FC<RelationshipViewProps> = ({
  relationship,
  index,
  displayRelationshipTypes,
  showValidationErrors = false,
  showMissingPersonSelectionError = false,
  onPersonConfirmed,
  remove,
}) => {
  const { t } = useTranslation(moduleName);
  const config = useConfig<RegistrationConfig>();
  const effectiveConfig = config?.sections ? getEffectiveRegistrationConfig(config) : config;
  const resources = useContext(ResourcesContext);
  const { identifierTypes, setFieldValue, values, isOffline } = React.useContext(PatientRegistrationContext);
  const hasDocumentFields = usesPeruIdentityDocuments(resources?.identifierTypes ?? identifierTypes);
  const [selectedExistingPerson, setSelectedExistingPerson] = useState<PersonSearchResult | null>(null);
  const [personEntryMode, setPersonEntryMode] = useState<PersonEntryMode>(relationship.newPerson ? 'create' : 'search');
  const [isEditingNewPerson, setIsEditingNewPerson] = useState(!relationship.newPerson);
  const [focusedControlId, setFocusedControlId] = useState<string | null>(null);
  const [newPersonValues, setNewPersonValues] = useState<ResponsiblePersonFormValues>({
    ...initialResponsiblePersonValues,
    ...relationship.newPerson,
    relationshipType: relationship.relationshipType ?? '',
  });
  const [touchedFields, setTouchedFields] = useState<Partial<Record<ResponsiblePersonField, boolean>>>({});
  const searchBoxId = `relationships[${index}].relatedPersonUuid`;
  const newRelationship = !relationship.uuid;
  const isPendingNewPerson = !relationship.relatedPersonUuid && !!relationship.newPerson;
  const genderOptions = config?.fieldConfigurations?.gender ?? defaultGenderOptions;
  const today = new Date();
  const oldestAllowedBirthdate = getOldestAllowedPatientBirthdate(getLocalCalendarDate(today));
  const minimumBirthdate = oldestAllowedBirthdate
    ? (calendarDateToLocalDate(oldestAllowedBirthdate) ?? undefined)
    : undefined;
  const minorResponsibleRelationshipTypes =
    effectiveConfig?.relationshipOptions?.minorResponsibleRelationshipTypes ?? [];
  const personFormValues = useMemo(
    () => ({
      ...newPersonValues,
      relationshipType: relationship.relationshipType ?? newPersonValues.relationshipType,
    }),
    [newPersonValues, relationship.relationshipType],
  );

  // A parent or guardian answers for a minor by law. Any other relative does so only when chosen.
  const isMinor = isMinorPatient(values);
  const isLegalResponsible = isMinor && minorResponsibleRelationshipTypes.includes(personFormValues.relationshipType);
  const minimumAge = isLegalResponsible ? getMinimumResponsibleAge(personFormValues.relationshipType) : undefined;
  const requiresDocument = hasDocumentFields && (isLegalResponsible || (isMinor && !!relationship.isCompanion));

  const usesPatientDocument = Object.values(values.identifiers ?? {}).some(
    ({ identifierValue }) => !!identifierValue && identifierValue === personFormValues.documentNumber,
  );

  const personFormErrors = useMemo(
    () =>
      validateResponsiblePersonForm(personFormValues, {
        minimumAge,
        requireDocument: requiresDocument,
        usesPatientDocument,
      }),
    [minimumAge, personFormValues, requiresDocument, usesPatientDocument],
  );
  const isNewPersonComplete = personEntryMode === 'create' && !hasResponsiblePersonFormErrors(personFormErrors);
  // A saved person opens again when a change in the patient or in the family link leaves something missing.
  const isChoosingPerson =
    newRelationship && !relationship.relatedPersonUuid && (isEditingNewPerson || !isNewPersonComplete);
  const showMissingExistingPersonError =
    personEntryMode === 'search' && isChoosingPerson && showMissingPersonSelectionError;

  // Complete data counts without pressing the button below, so that registering the patient never loses it.
  useEffect(() => {
    const nextPerson = isNewPersonComplete ? personFormValues : undefined;

    if (isChoosingPerson && relationship.newPerson !== nextPerson) {
      setFieldValue(`relationships[${index}].newPerson`, nextPerson);
    }
  }, [index, isChoosingPerson, isNewPersonComplete, personFormValues, relationship.newPerson, setFieldValue]);

  useLayoutEffect(() => {
    if (focusedControlId) {
      document.getElementById(focusedControlId)?.focus();
      setFocusedControlId(null);
    }
  }, [focusedControlId]);

  const handleRelationshipTypeChange = useCallback(
    (event) => {
      const { target } = event;
      const field = target.name;
      const value = target.options[target.selectedIndex].value;
      setFieldValue(field, value);
      setFieldValue(`relationships[${index}].relation`, target.options[target.selectedIndex].text);
      setNewPersonValues((currentValues) => ({ ...currentValues, relationshipType: value }));
      setTouchedFields((currentFields) => ({ ...currentFields, relationshipType: true }));
      if (!relationship?.action) {
        setFieldValue(`relationships[${index}].action`, 'UPDATE');
      }
    },
    [index, relationship?.action, setFieldValue],
  );

  const saveRelatedPerson = useCallback(
    (person: PersonSearchResult | null) => {
      const relatedPerson = {
        relatedPersonUuid: person?.uuid ?? '',
        relatedPersonName: person ? getPersonSearchResultDisplay(person) : '',
        relatedPersonAge: getPersonSearchResultAge(person),
        relatedPersonBirthdate: person?.person?.birthdate ?? person?.birthdate,
        relatedPersonBirthdateEstimated: person?.person?.birthdateEstimated ?? person?.birthdateEstimated,
      };

      Object.entries(relatedPerson).forEach(([field, value]) => {
        setFieldValue(`relationships[${index}].${field}`, value);
      });
    },
    [index, setFieldValue],
  );

  const getUnsuitableAgeText = useCallback(
    (person: PersonSearchResult | null) => {
      const personAge = getPersonSearchResultAge(person);

      if (!person || !minimumAge || (typeof personAge === 'number' && personAge >= minimumAge)) {
        return null;
      }

      return typeof personAge === 'number'
        ? getMinimumAgeText(t, personFormValues.relationshipType)
        : t('responsiblePersonAgeUnknown', 'The responsible person must have a known age or date of birth');
    },
    [minimumAge, personFormValues.relationshipType, t],
  );
  const unsuitablePersonText = getUnsuitableAgeText(selectedExistingPerson);

  const selectExistingPerson = useCallback(
    (person: PersonSearchResult | null) => {
      setSelectedExistingPerson(person);

      if (person || relationship.relatedPersonUuid) {
        saveRelatedPerson(getUnsuitableAgeText(person) ? null : person);
      }
      if (person && relationship.newPerson) {
        setFieldValue(`relationships[${index}].newPerson`, undefined);
      }
      if (person && !getUnsuitableAgeText(person)) {
        onPersonConfirmed(index);
      }
    },
    [
      getUnsuitableAgeText,
      index,
      onPersonConfirmed,
      relationship.newPerson,
      relationship.relatedPersonUuid,
      saveRelatedPerson,
      setFieldValue,
    ],
  );

  // The family link or the age of the patient can change after the person was chosen.
  useEffect(() => {
    const suitablePerson = unsuitablePersonText ? null : selectedExistingPerson;

    if (selectedExistingPerson && (relationship.relatedPersonUuid ?? '') !== (suitablePerson?.uuid ?? '')) {
      saveRelatedPerson(suitablePerson);
    }
  }, [relationship.relatedPersonUuid, saveRelatedPerson, selectedExistingPerson, unsuitablePersonText]);

  const searchPerson = async (query: string) => {
    const abortController = new AbortController();
    const people = await fetchPerson(query, abortController, { requireFreshNetwork: !isOffline });
    return people.filter((person) => person.uuid !== values.patientUuid);
  };

  const deleteRelationship = useCallback(() => {
    if (relationship.action === 'ADD') {
      remove(index);
    } else {
      setFieldValue(`relationships[${index}].action`, 'DELETE');
    }
  }, [relationship, index, remove, setFieldValue]);

  const restoreRelationship = useCallback(() => {
    setFieldValue(`relationships[${index}]`, {
      ...relationship,
      action: undefined,
      relationshipType: relationship.initialrelationshipTypeValue,
    });
  }, [index, setFieldValue, relationship]);

  const handlePersonEntryModeChange = useCallback((event) => {
    setSelectedExistingPerson(null);
    setPersonEntryMode(event.name as PersonEntryMode);
  }, []);

  const handleRegisterNewPerson = (query: string) => {
    const dniDefinition = getDocumentTypeDefinitionByConcept(documentTypeConceptUuids.dni);
    const documentNumber = normalizeDocumentNumber(query, dniDefinition);
    const searchedByDni = hasDocumentFields && isValidDocumentNumber(documentNumber, dniDefinition);

    if (searchedByDni) {
      setNewPersonValues((currentValues) => ({
        ...currentValues,
        documentTypeConceptUuid: documentTypeConceptUuids.dni,
        documentNumber,
      }));
    }
    setPersonEntryMode('create');
    setFocusedControlId(
      `relationships[${index}].newPerson.${hasDocumentFields && !searchedByDni ? 'documentNumber' : 'givenName'}`,
    );
  };

  const handleChangePerson = () => {
    selectExistingPerson(null);
    setPersonEntryMode('search');
    setFocusedControlId(searchBoxId);
  };

  const handleUseRegisteredPerson = (person: PersonSearchResult) => {
    selectExistingPerson(person);
    setPersonEntryMode('search');
    // The search box is there only when the person cannot be chosen, and it tells why.
    setFocusedControlId(searchBoxId);
  };

  const handleNewPersonFieldChange = useCallback(
    (field: ResponsiblePersonField) => (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
      setNewPersonValues((currentValues) => ({
        ...currentValues,
        [field]:
          field === 'phone' || field === 'mobilePhone'
            ? sanitizePhoneInput(event.target.value, field === 'mobilePhone')
            : field === 'estimatedAge'
              ? sanitizeEstimatedAgeInput(event.target.value)
              : event.target.value,
      }));
    },
    [],
  );

  const handleBirthdateModeChange = useCallback((event: { name?: string | number }) => {
    const birthdateEstimated = event.name === 'unknown';
    setNewPersonValues((currentValues) => ({
      ...currentValues,
      birthdate: '',
      birthdateEstimated,
      estimatedAge: '',
    }));
    setTouchedFields((currentFields) => ({
      ...currentFields,
      birthdate: false,
      estimatedAge: false,
    }));
  }, []);

  const handleResponsibleBirthdateChange = useCallback((birthdate: Date) => {
    setNewPersonValues((currentValues) => ({ ...currentValues, birthdate }));
    setTouchedFields((currentFields) => ({ ...currentFields, birthdate: true }));
  }, []);

  const handleResponsibleGenderChange = useCallback((gender: string | number | undefined) => {
    setNewPersonValues((currentValues) => ({ ...currentValues, gender: String(gender ?? '') }));
    setTouchedFields((currentFields) => ({ ...currentFields, gender: true }));
  }, []);

  const handleResponsibleAddressChange = useCallback((address: FormValues['address']) => {
    setNewPersonValues((currentValues) => ({ ...currentValues, address }));
  }, []);

  const markNewPersonFieldTouched = useCallback(
    (field: ResponsiblePersonField) => () => {
      setTouchedFields((currentFields) => ({
        ...currentFields,
        [field]: true,
      }));
    },
    [],
  );

  const markAllNewPersonFieldsTouched = useCallback(() => {
    setTouchedFields({
      givenName: true,
      middleName: true,
      familyName: true,
      familyName2: true,
      gender: true,
      birthdate: true,
      birthdateEstimated: true,
      estimatedAge: true,
      phone: true,
      mobilePhone: true,
      address: true,
      relationshipType: true,
      documentNumber: true,
    });
  }, []);

  const getFieldError = useCallback(
    (field: ResponsiblePersonField, errors: ResponsiblePersonValidationErrors) =>
      (showValidationErrors || touchedFields[field]) && errors[field] ? t(errors[field], errors[field]) : undefined,
    [showValidationErrors, t, touchedFields],
  );

  // The person is NOT created here: it is stored on the relationship row and persisted
  // at form submit, right before its relationship, so abandoning the registration never
  // leaves an orphaned person in the database.
  const handleConfirmNewPerson = useCallback(() => {
    if (!isNewPersonComplete) {
      markAllNewPersonFieldsTouched();
      return;
    }

    setFieldValue(`relationships[${index}].newPerson`, personFormValues);
    setFieldValue(`relationships[${index}].relationshipType`, personFormValues.relationshipType);
    setFieldValue(`relationships[${index}].action`, 'ADD');
    setIsEditingNewPerson(false);
    onPersonConfirmed(index);
  }, [index, isNewPersonComplete, markAllNewPersonFieldsTouched, onPersonConfirmed, personFormValues, setFieldValue]);

  const handleEditPendingPerson = useCallback(() => {
    if (relationship.newPerson) {
      setNewPersonValues({ ...initialResponsiblePersonValues, ...relationship.newPerson });
    }
    setPersonEntryMode('create');
    setIsEditingNewPerson(true);
    setFocusedControlId(`relationships[${index}].newPerson.givenName`);
  }, [index, relationship.newPerson]);

  return relationship.action !== 'DELETE' ? (
    <div className={styles.relationship}>
      <div className={styles.relationshipHeader}>
        <h4 className={styles.productiveHeading}>{t('relationshipPlaceholder', 'Family member or companion')}</h4>
        <Button
          kind="ghost"
          iconDescription={t('deleteRelationshipTooltipText', 'Delete')}
          hasIconOnly
          type="button"
          onClick={deleteRelationship}
        >
          <TrashCan size={16} className={styles.trashCan} />
        </Button>
      </div>
      <div className={styles.relationshipTypeRow}>
        <div className={styles.selectRelationshipType}>
          <Layer>
            <Select
              id={`relationships[${index}].relationshipType`}
              labelText={t('relationshipToPatient', 'Relationship to patient')}
              onChange={handleRelationshipTypeChange}
              onBlur={markNewPersonFieldTouched('relationshipType')}
              name={`relationships[${index}].relationshipType`}
              defaultValue={relationship?.relationshipType ?? 'placeholder-item'}
              invalid={!!getFieldError('relationshipType', personFormErrors)}
              invalidText={getFieldError('relationshipType', personFormErrors)}
            >
              <SelectItem disabled hidden value="placeholder-item" text={t('selectAnOption', 'Select an option')} />
              {displayRelationshipTypes.map((relationshipType) => (
                <SelectItem
                  text={relationshipType.display}
                  value={`${relationshipType.uuid}/${relationshipType.direction}`}
                  key={`relationship-${relationshipType.uuid}-${relationshipType.direction}`}
                />
              ))}
            </Select>
          </Layer>
        </div>
      </div>
      {isChoosingPerson ? (
        <div className={styles.personEntry}>
          <ContentSwitcher
            className={styles.personEntrySwitcher}
            size="sm"
            selectedIndex={personEntryMode === 'search' ? 0 : 1}
            onChange={handlePersonEntryModeChange}
          >
            <Switch name="search" text={t('searchPerson', 'Search person')} />
            <Switch name="create" text={t('newPerson', 'New person')} />
          </ContentSwitcher>
          {personEntryMode === 'search' ? (
            <div className={styles.searchBox}>
              <Autosuggest<PersonSearchResult>
                id={searchBoxId}
                labelText={
                  hasDocumentFields
                    ? t('relativeSearchLabelText', 'Full name or document number')
                    : t('relativeFullNameLabelText', 'Full name')
                }
                placeholder={t('relativeSearchPlaceholder', 'Search')}
                closeButtonLabelText={t('clearSearch', 'Clear search')}
                defaultValue={relationship.relatedPersonName}
                onSuggestionSelected={(_field, _uuid, person) => selectExistingPerson(person ?? null)}
                invalid={!!unsuitablePersonText || showMissingExistingPersonError}
                invalidText={
                  unsuitablePersonText ??
                  t('responsibleExistingPersonRequired', 'Choose somebody from the search or register a new person')
                }
                getSearchResults={searchPerson}
                getDisplayValue={(item) => getPersonSearchResultDisplay(item)}
                getDescription={getPersonSearchResultDescription}
                getFieldValue={(item) => item.uuid}
                noResultsText={t('relativeNotFound', 'Nobody registered matches this search.')}
                renderNoResultsAction={(query) => (
                  <Button type="button" kind="tertiary" size="sm" onClick={() => handleRegisterNewPerson(query)}>
                    {t('createResponsiblePerson', 'Register new person')}
                  </Button>
                )}
                searchingText={t('searching', 'Searching...')}
                searchFailedText={t('relativeSearchFailed', 'The search failed. Try again.')}
              />
            </div>
          ) : (
            <div className={styles.responsiblePersonForm}>
              <div className={styles.responsiblePersonGrid}>
                {hasDocumentFields ? (
                  <ResponsibleDocumentFields
                    document={newPersonValues}
                    idPrefix={`relationships[${index}].newPerson`}
                    invalidText={getFieldError('documentNumber', personFormErrors)}
                    isRequired={requiresDocument}
                    onBlur={markNewPersonFieldTouched('documentNumber')}
                    onChange={(document) => setNewPersonValues((currentValues) => ({ ...currentValues, ...document }))}
                    onUsePerson={handleUseRegisteredPerson}
                    searchPerson={searchPerson}
                  />
                ) : null}
                <h4 className={`${fieldStyles.productiveHeading02Light} ${styles.formSubheading}`}>
                  {t('fullNameLabelText', 'Full Name')}
                </h4>
                <Layer>
                  <TextInput
                    id={`relationships[${index}].newPerson.givenName`}
                    labelText={t('responsibleGivenName', 'First name')}
                    value={newPersonValues.givenName}
                    maxLength={patientGivenNameMaxLength}
                    onChange={handleNewPersonFieldChange('givenName')}
                    onBlur={markNewPersonFieldTouched('givenName')}
                    invalid={!!getFieldError('givenName', personFormErrors)}
                    invalidText={getFieldError('givenName', personFormErrors)}
                    required
                  />
                </Layer>
                <Layer>
                  <TextInput
                    id={`relationships[${index}].newPerson.middleName`}
                    labelText={t('responsibleMiddleName', 'Middle name (optional)')}
                    value={newPersonValues.middleName}
                    maxLength={patientGivenNameMaxLength}
                    onChange={handleNewPersonFieldChange('middleName')}
                    onBlur={markNewPersonFieldTouched('middleName')}
                    invalid={!!getFieldError('middleName', personFormErrors)}
                    invalidText={getFieldError('middleName', personFormErrors)}
                  />
                </Layer>
                <Layer>
                  <TextInput
                    id={`relationships[${index}].newPerson.familyName`}
                    labelText={t('responsibleFamilyName', 'Family name')}
                    value={newPersonValues.familyName}
                    maxLength={patientFamilyNameMaxLength}
                    onChange={handleNewPersonFieldChange('familyName')}
                    onBlur={markNewPersonFieldTouched('familyName')}
                    invalid={!!getFieldError('familyName', personFormErrors)}
                    invalidText={getFieldError('familyName', personFormErrors)}
                    required
                  />
                </Layer>
                <Layer>
                  <TextInput
                    id={`relationships[${index}].newPerson.familyName2`}
                    labelText={t('responsibleFamilyName2', 'Second family name')}
                    value={newPersonValues.familyName2}
                    maxLength={patientFamilyNameMaxLength}
                    onChange={handleNewPersonFieldChange('familyName2')}
                    onBlur={markNewPersonFieldTouched('familyName2')}
                    invalid={!!getFieldError('familyName2', personFormErrors)}
                    invalidText={getFieldError('familyName2', personFormErrors)}
                    required
                  />
                </Layer>
                <div className={styles.responsibleBirthField}>
                  <h4 className={`${fieldStyles.productiveHeading02Light} ${fieldStyles.requiredHeading}`}>
                    {t('birthFieldLabelText', 'Birth')}
                  </h4>
                  <div className={styles.birthdateMode}>
                    <span className={fieldStyles.label01}>{t('dobToggleLabelText', 'Date of birth known?')}</span>
                    <ContentSwitcher
                      size="sm"
                      selectedIndex={newPersonValues.birthdateEstimated ? 1 : 0}
                      onChange={handleBirthdateModeChange}
                    >
                      <Switch name="known" text={t('yes', 'Yes')} />
                      <Switch name="unknown" text={t('no', 'No')} />
                    </ContentSwitcher>
                  </div>
                  <Layer>
                    {newPersonValues.birthdateEstimated ? (
                      <TextInput
                        id={`relationships[${index}].newPerson.estimatedAge`}
                        type="number"
                        labelText={t('responsibleEstimatedAgeRequiredLabel', 'Approximate age')}
                        value={newPersonValues.estimatedAge}
                        min={minimumAge ?? 0}
                        max={MAX_PATIENT_AGE_YEARS}
                        onKeyDown={preventInvalidResponsibleAgeKey}
                        onPaste={preventInvalidResponsibleAgePaste}
                        onChange={handleNewPersonFieldChange('estimatedAge')}
                        onBlur={markNewPersonFieldTouched('estimatedAge')}
                        invalid={!!getFieldError('estimatedAge', personFormErrors)}
                        invalidText={getFieldError('estimatedAge', personFormErrors)}
                        required
                      />
                    ) : (
                      <OpenmrsDatePicker
                        id={`relationships[${index}].newPerson.birthdate`}
                        labelText={t('dateOfBirthLabelText', 'Date of birth')}
                        value={newPersonValues.birthdate}
                        minDate={minimumBirthdate}
                        maxDate={today}
                        onChange={handleResponsibleBirthdateChange}
                        onBlur={markNewPersonFieldTouched('birthdate')}
                        isInvalid={!!getFieldError('birthdate', personFormErrors)}
                        invalidText={getFieldError('birthdate', personFormErrors)}
                        isRequired
                      />
                    )}
                  </Layer>
                </div>
                <div className={styles.responsibleGenderField}>
                  <h4 className={`${fieldStyles.productiveHeading02Light} ${fieldStyles.requiredHeading}`}>
                    {t('sexFieldLabelText', 'Sex')}
                  </h4>
                  <RadioButtonGroup
                    name={`relationships[${index}].newPerson.gender`}
                    legendText={t('genderLabelText', 'Sex')}
                    orientation="vertical"
                    onChange={handleResponsibleGenderChange}
                    valueSelected={newPersonValues.gender}
                  >
                    {genderOptions.map((option) => (
                      <RadioButton
                        key={option.label ?? option.value}
                        id={`relationships-${index}-gender-${option.value}`}
                        value={option.value}
                        labelText={t(option.label ?? option.value, option.label ?? option.value)}
                      />
                    ))}
                  </RadioButtonGroup>
                  {getFieldError('gender', personFormErrors) ? (
                    <div className={fieldStyles.radioFieldError}>{getFieldError('gender', personFormErrors)}</div>
                  ) : null}
                </div>
                <Layer>
                  <TextInput
                    id={`relationships[${index}].newPerson.phone`}
                    labelText={`${t('phoneFieldLabel', 'Phone number')} (${t('optional', 'optional')})`}
                    value={newPersonValues.phone}
                    inputMode="tel"
                    maxLength={20}
                    placeholder="012345678"
                    helperText={t('phoneHelperText', 'Enter digits only.')}
                    onChange={handleNewPersonFieldChange('phone')}
                    onBlur={markNewPersonFieldTouched('phone')}
                    invalid={!!getFieldError('phone', personFormErrors)}
                    invalidText={getFieldError('phone', personFormErrors)}
                  />
                </Layer>
                <Layer>
                  <TextInput
                    id={`relationships[${index}].newPerson.mobilePhone`}
                    labelText={`${t('mobilePhoneFieldLabel', 'Mobile phone number')} (${t('optional', 'optional')})`}
                    value={newPersonValues.mobilePhone}
                    inputMode="tel"
                    maxLength={20}
                    placeholder="987654321"
                    helperText={t(
                      'mobilePhoneHelperText',
                      'Enter digits only. Use +51 when including the country code.',
                    )}
                    onChange={handleNewPersonFieldChange('mobilePhone')}
                    onBlur={markNewPersonFieldTouched('mobilePhone')}
                    invalid={!!getFieldError('mobilePhone', personFormErrors)}
                    invalidText={getFieldError('mobilePhone', personFormErrors)}
                  />
                </Layer>
                <div className={styles.responsibleAddressFields}>
                  <ResponsiblePersonAddressEditor
                    address={newPersonValues.address}
                    idPrefix={`relationships[${index}].newPerson.address`}
                    onChange={handleResponsibleAddressChange}
                  />
                </div>
              </div>
              <div className={styles.createPersonActions}>
                <Button type="button" kind="tertiary" size="md" onClick={handleConfirmNewPerson}>
                  {t('confirmResponsiblePersonAction', 'Save companion or responsible person')}
                </Button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className={styles.selectedPerson}>
          <span className={styles.labelText}>{t('relativeFullNameLabelText', 'Full name')}</span>
          <p className={styles.bodyShort02}>
            {getRelativeName(relationship) || t('selectedPerson', 'Selected person')}
          </p>
          {isPendingNewPerson ? (
            <>
              <p className={styles.labelText}>{t('pendingResponsiblePersonNote', 'Will be saved with the patient.')}</p>
              <Button type="button" kind="ghost" size="sm" onClick={handleEditPendingPerson}>
                {t('editPendingResponsiblePerson', 'Edit companion or responsible person')}
              </Button>
            </>
          ) : newRelationship ? (
            <Button type="button" kind="ghost" size="sm" onClick={handleChangePerson}>
              {t('changeRelatedPerson', 'Choose another person')}
            </Button>
          ) : null}
        </div>
      )}
    </div>
  ) : (
    <InlineNotification kind="info" title={t('relationshipRemovedText', 'Family member or companion removed')}>
      {
        <NotificationActionButton onClick={restoreRelationship}>
          {t('restoreRelationshipActionButton', 'Undo')}
        </NotificationActionButton>
      }
    </InlineNotification>
  );
};

interface RelationshipsSectionProps {
  defaultNewRelationship?: boolean;
}

interface PrimaryResponsibleSectionProps {
  onChosen: () => void;
  relationships?: Array<RelationshipValue>;
  setFieldValue: (field: string, value: unknown) => void;
}

const PrimaryResponsibleSection: React.FC<PrimaryResponsibleSectionProps> = ({
  onChosen,
  relationships = [],
  setFieldValue,
}) => {
  const { t } = useTranslation(moduleName);
  const availableRelationships = relationships
    .map((relationship, index) => ({ relationship, index }))
    .filter(
      ({ relationship }) =>
        relationship.action !== 'DELETE' && !!relationship.relationshipType && hasRelatedPerson(relationship),
    );

  const handlePrimaryResponsibleChange = useCallback(
    (selectedIndex: number, checked: boolean) => {
      onChosen();
      relationships.forEach((relationship, index) => {
        const shouldBePrimary = checked && index === selectedIndex;
        if (!!relationship.isCompanion === shouldBePrimary) {
          return;
        }

        setFieldValue(`relationships[${index}].isCompanion`, shouldBePrimary);
        if (relationship.uuid && relationship.action !== 'ADD' && relationship.action !== 'DELETE') {
          setFieldValue(`relationships[${index}].action`, 'UPDATE');
        }
      });
    },
    [onChosen, relationships, setFieldValue],
  );

  if (!availableRelationships.length) {
    return null;
  }

  return (
    <div id="patient-responsible-section" className={styles.relationshipSection}>
      <div className={styles.sectionHeading}>
        <h3>{t('patientResponsibleSection', 'Patient responsible person')}</h3>
        <p>{t('patientResponsibleHelpText', 'Select only one person as the primary responsible person.')}</p>
      </div>
      {hasMultiplePrimaryResponsiblePersons(relationships) ? (
        <InlineNotification
          kind="error"
          lowContrast
          title={t('patientCanOnlyHaveOnePrimaryResponsible', 'Select only one primary responsible person')}
        />
      ) : null}
      <div className={styles.responsibleOptions}>
        {availableRelationships.map(({ relationship, index }) => {
          const relationshipLabel = relationship.relation ? ` · ${formatSentenceCase(relationship.relation)}` : '';
          const isTooYoung = isUnderageResponsibleRelationship({ ...relationship, isCompanion: true });

          return (
            <Checkbox
              key={`responsible-${getRelationshipKey(relationship)}`}
              id={`relationships[${index}].isCompanion`}
              labelText={`${getRelativeName(relationship)}${relationshipLabel}`}
              checked={!!relationship.isCompanion}
              disabled={!relationship.isCompanion && isTooYoung}
              helperText={isTooYoung ? getMinimumAgeText(t, relationship.relationshipType) : undefined}
              onChange={(_event, { checked }) => handlePrimaryResponsibleChange(index, checked)}
            />
          );
        })}
      </div>
    </div>
  );
};

export const RelationshipsSection: React.FC<RelationshipsSectionProps> = ({ defaultNewRelationship = false }) => {
  const { relationshipTypes, relationshipTypesError, isLoadingRelationshipTypes } = useContext(ResourcesContext);
  const relationshipTypeResults = Array.isArray(relationshipTypes) ? [] : relationshipTypes?.results;
  const registrationContext = useContext(PatientRegistrationContext);
  const values = registrationContext?.values ?? ({} as FormValues);
  const { setFieldValue } = registrationContext ?? {};
  const configuredConfig = useConfig() as RegistrationConfig;
  const config = configuredConfig?.sections ? getEffectiveRegistrationConfig(configuredConfig) : configuredConfig;
  const [hasSeededDefaultRelationship, setHasSeededDefaultRelationship] = useState(false);
  const [pendingResponsibleSelectionIndex, setPendingResponsibleSelectionIndex] = useState<number | null>(null);
  const previouslyRequiredResponsiblePerson = useRef(false);
  const hasChosenResponsible = useRef(false);
  const [, relationshipsMeta] = useField<Array<RelationshipValue>>('relationships');
  const { t } = useTranslation(moduleName);
  const isMinor = isMinorPatient(values);
  const requiresResponsiblePerson = needsResponsiblePerson(values, config);
  const requiresResponsibleRelationship = isMinor && requiresResponsiblePerson;
  const minorResponsibleRelationshipTypes = config?.relationshipOptions?.minorResponsibleRelationshipTypes ?? [];
  const companionRelationshipTypeUuid = config?.relationshipOptions?.companionRelationshipType?.split('/')[0];
  const hasRelationshipTypes = !!relationshipTypeResults?.length;
  const displayRelationshipTypes = useMemo(() => {
    if (!hasRelationshipTypes) {
      return [];
    }

    const types: RelationshipType[] = [];
    relationshipTypeResults.forEach((type) => {
      const aIsToB = {
        display: getLocalizedRelationshipLabel(type.displayAIsToB || type.displayBIsToA || '', t),
        uuid: type.uuid,
        direction: 'aIsToB',
        weight: type.weight,
      };
      const bIsToA = {
        display: getLocalizedRelationshipLabel(type.displayBIsToA || type.displayAIsToB || '', t),
        uuid: type.uuid,
        direction: 'bIsToA',
        weight: type.weight,
      };
      aIsToB.display === bIsToA.display
        ? types.push(aIsToB)
        : bIsToA.display === 'Patient'
          ? types.push(aIsToB, { display: `Patient (${aIsToB.display})`, uuid: type.uuid, direction: 'bIsToA' })
          : types.push(aIsToB, bIsToA);
    });

    return types;
  }, [hasRelationshipTypes, relationshipTypeResults, t]);
  const hasUnderageResponsible = hasUnderageResponsibleRelationship(
    values.relationships,
    minorResponsibleRelationshipTypes,
  );
  const hasResponsible = hasResponsibleRelationship(values.relationships, minorResponsibleRelationshipTypes);
  const couldBeResponsible = hasResponsibleRelationship(
    values.relationships?.map((relationship) => ({ ...relationship, isCompanion: true })),
  );
  const hasResponsibleWithUnknownAge = hasResponsibleRelationshipWithUnknownAge(
    values.relationships,
    minorResponsibleRelationshipTypes,
  );
  const unknownResponsibleAgeError =
    relationshipsMeta.touched && requiresResponsibleRelationship && hasResponsibleWithUnknownAge
      ? t('responsiblePersonAgeUnknown', 'The responsible person must have a known age or date of birth')
      : null;
  const missingResponsibleRelationshipError =
    relationshipsMeta.touched &&
    requiresResponsibleRelationship &&
    !hasUnderageResponsible &&
    !hasResponsibleWithUnknownAge &&
    !hasResponsible
      ? couldBeResponsible
        ? t('choosePrimaryResponsible', 'Choose who is the primary responsible person.')
        : t(
            'responsibleRelationshipRequiredForMinor',
            'For minors, record a responsible family member, guardian, or legal representative.',
          )
      : null;
  const relationshipError =
    unknownResponsibleAgeError ??
    missingResponsibleRelationshipError ??
    (relationshipsMeta.touched && typeof relationshipsMeta.error === 'string' ? t(relationshipsMeta.error) : null);
  const visibleRelationshipTypes = useMemo(
    () => getDisplayRelationshipTypes(displayRelationshipTypes, isMinor, companionRelationshipTypeUuid),
    [companionRelationshipTypeUuid, displayRelationshipTypes, isMinor],
  );
  const onlyPossibleResponsibleIndex = requiresResponsiblePerson
    ? getOnlyPossibleResponsibleIndex(values.relationships)
    : -1;

  const noLongerResponsibleIndex =
    values.relationships?.findIndex(
      (relationship) => relationship.action === 'ADD' && isUnderageResponsibleRelationship(relationship),
    ) ?? -1;

  // With a single candidate there is nothing to choose. Whoever unmarks it has the last word.
  useEffect(() => {
    if (onlyPossibleResponsibleIndex >= 0 && !hasChosenResponsible.current) {
      setFieldValue?.(`relationships[${onlyPossibleResponsibleIndex}].isCompanion`, true);
    }
  }, [onlyPossibleResponsibleIndex, setFieldValue]);

  // Correcting the age or the family link of a relative being added can rule them out as responsible.
  useEffect(() => {
    if (noLongerResponsibleIndex >= 0) {
      setFieldValue?.(`relationships[${noLongerResponsibleIndex}].isCompanion`, false);
    }
  }, [noLongerResponsibleIndex, setFieldValue]);

  useLayoutEffect(() => {
    if (pendingResponsibleSelectionIndex === null) {
      return;
    }

    const responsibleSection = document.getElementById('patient-responsible-section');
    const responsibleOption = document.getElementById(`relationships[${pendingResponsibleSelectionIndex}].isCompanion`);
    if (responsibleOption) {
      responsibleSection?.scrollIntoView({ block: 'center', inline: 'nearest' });
      responsibleOption.focus({ preventScroll: true });
    } else {
      // The person was found before telling who they are to the patient: that is what is missing.
      document.getElementById(`relationships[${pendingResponsibleSelectionIndex}].relationshipType`)?.focus();
    }
    setPendingResponsibleSelectionIndex(null);
  }, [pendingResponsibleSelectionIndex]);

  useEffect(() => {
    const wasRequired = previouslyRequiredResponsiblePerson.current;
    previouslyRequiredResponsiblePerson.current = requiresResponsiblePerson;

    if (wasRequired && !requiresResponsiblePerson && setFieldValue) {
      const relationships = values.relationships ?? [];
      const completedOrEditedRelationships = relationships.filter(
        (relationship) => !isEmptyNewRelationship(relationship),
      );

      if (completedOrEditedRelationships.length !== relationships.length) {
        setFieldValue('relationships', completedOrEditedRelationships, true);
      }
      setHasSeededDefaultRelationship(false);
    }
  }, [requiresResponsiblePerson, setFieldValue, values.relationships]);

  useEffect(() => {
    if (
      defaultNewRelationship &&
      requiresResponsiblePerson &&
      hasRelationshipTypes &&
      !hasSeededDefaultRelationship &&
      setFieldValue &&
      !values.relationships?.length
    ) {
      setFieldValue('relationships', [
        {
          clientId: getRelationshipClientId(),
          relatedPersonUuid: '',
          action: 'ADD',
        },
      ]);
      setHasSeededDefaultRelationship(true);
    }
  }, [
    defaultNewRelationship,
    hasRelationshipTypes,
    hasSeededDefaultRelationship,
    requiresResponsiblePerson,
    setFieldValue,
    values.relationships?.length,
  ]);

  if (isLoadingRelationshipTypes && !hasRelationshipTypes) {
    return (
      <section aria-label="Loading relationships section">
        <div role="progressbar">
          <SkeletonText />
        </div>
      </section>
    );
  }

  if (!hasRelationshipTypes) {
    return (
      <section aria-label="Relationships section">
        <InlineNotification
          kind={relationshipTypesError ? 'error' : 'warning'}
          lowContrast
          title={t('relationshipTypesUnavailableTitle', 'Relationship types unavailable')}
          subtitle={t(
            'relationshipTypesUnavailableSubtitle',
            'Refresh the page. If the problem continues, check that relationship types are configured and that your session is active.',
          )}
        />
      </section>
    );
  }

  return (
    <section aria-label="Relationships section">
      <FieldArray name="relationships">
        {({
          push,
          remove,
          form: {
            submitCount,
            values: { relationships },
          },
        }) => (
          <div>
            <div className={styles.relationshipSection}>
              <div className={styles.sectionHeading}>
                <h3>{t('patientFamilyLinksSection', 'Patient family links')}</h3>
                <p>
                  {requiresResponsibleRelationship
                    ? t('minorFamilyLinksHelpText', 'Add the mother, the father or the guardian.')
                    : t('patientFamilyLinksHelpText', 'Add the family members linked to the patient.')}
                </p>
              </div>
              {relationshipError ? (
                <div className={`${fieldStyles.fieldError} ${styles.sectionError}`} role="alert">
                  {relationshipError}
                </div>
              ) : null}
              {hasMultipleFatherRelationships(relationships) ? (
                <InlineNotification
                  kind="error"
                  lowContrast
                  title={t('patientCanOnlyHaveOneFather', 'The patient can only have one father')}
                />
              ) : null}
              {hasMultipleMotherRelationships(relationships) ? (
                <InlineNotification
                  kind="error"
                  lowContrast
                  title={t('patientCanOnlyHaveOneMother', 'The patient can only have one mother')}
                />
              ) : null}
              {hasUnderageResponsibleRelationship(relationships, minorResponsibleRelationshipTypes) ? (
                <InlineNotification
                  kind="error"
                  lowContrast
                  title={t('responsiblePersonMustBeAdult', 'Responsible person must be an adult')}
                  subtitle={t(
                    'responsiblePersonMustBeAdultHelpText',
                    'A minor cannot be assigned as the responsible person for a patient.',
                  )}
                />
              ) : null}
              {relationships && relationships.length > 0
                ? relationships.map((relationship: RelationshipValue, index) => (
                    <div key={getRelationshipKey(relationship)} className={sectionStyles.formSection}>
                      <RelationshipView
                        relationship={relationship}
                        index={index}
                        displayRelationshipTypes={visibleRelationshipTypes}
                        showValidationErrors={submitCount > 0 || !!relationshipsMeta.touched}
                        showMissingPersonSelectionError={
                          (submitCount > 0 || !!relationshipsMeta.touched) && !hasRelatedPerson(relationship)
                        }
                        onPersonConfirmed={setPendingResponsibleSelectionIndex}
                        remove={remove}
                      />
                    </div>
                  ))
                : null}
              <div className={styles.actions}>
                <Button
                  kind="ghost"
                  disabled={hasIncompleteRelationship(relationships)}
                  onClick={() =>
                    push({
                      clientId: getRelationshipClientId(),
                      relatedPersonUuid: '',
                      action: 'ADD',
                    })
                  }
                >
                  {t('addFamilyLinkButtonText', 'Add family link')}
                </Button>
                {hasIncompleteRelationship(relationships) ? (
                  <p className={styles.actionNote}>
                    {t('incompleteRelationshipHelpText', 'Complete the family link above before adding another one.')}
                  </p>
                ) : null}
              </div>
            </div>
            <PrimaryResponsibleSection
              onChosen={() => {
                hasChosenResponsible.current = true;
              }}
              relationships={relationships}
              setFieldValue={setFieldValue}
            />
          </div>
        )}
      </FieldArray>
    </section>
  );
};
