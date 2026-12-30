import {
  Button,
  ContentSwitcher,
  Form,
  InlineLoading,
  InlineNotification,
  Layer,
  Loading,
  Search,
  Select,
  SelectItem,
  Stack,
  Switch,
  Tag,
  TextArea,
  TextInput,
  Tile,
} from '@carbon/react';
import { CheckmarkFilled, SendFilled, User, UserFollow } from '@carbon/react/icons';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  age,
  getUserFacingErrorMessage,
  OpenmrsDatePicker,
  showSnackbar,
  useConfig,
  userHasAccess,
  useSession,
} from '@openmrs/esm-framework';
import {
  calendarDateToLocalDate,
  estimatePatientBirthdateFromAge,
  getLocalCalendarDate,
  getOldestAllowedPatientBirthdate,
  getPreferredIdentifier,
  MAX_PATIENT_AGE_YEARS,
  parsePatientBirthdate,
  shouldPreventPlainNumberKey,
  shouldPreventPlainNumberPaste,
  validatePlainNumberInput,
} from '@openmrs/esm-utils';
import dayjs from 'dayjs';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { z } from 'zod';
import type { Config } from '../config-schema';
import {
  generateIdentifier,
  saveEmergencyPatient,
  saveEmergencyResponsiblePerson,
} from '../resources/patient-registration.resource';
import { EmergencyNationalityField } from './components/emergency-nationality-field.component';
import InitialPrioritySelector, { type InitialPriority } from './components/initial-priority-selector.component';
import { getEmergencyIdentityDocumentTypes } from './emergency-identity-documents';
import { communicationConditions, getResponsibleType, responsibleTypes } from './emergency-intake-concepts';
import { buildEmergencyResponsiblePerson, describeEmergencyResponsiblePerson } from './emergency-responsible-person';
import { useInsuranceTypeConceptAnswers } from './insurance-type.resource';
import { getAutomaticNationalityUpdate, isCompletedPeruDni } from './patient-nationality';
import { useNationalityConceptAnswers } from './patient-nationality.resource';
import { buildEmergencyPatientAttributes } from './patient-registration-attributes';
import styles from './patient-search-registration.component.scss';
import {
  identificationStatusLabels,
  identificationStatusOptions,
  type QuickRegistrationFormData,
  quickRegistrationSchema,
} from './patient-search-registration.validation';
import type { SearchedPatient } from './types';
import { usePatientSearch } from './usePatientSearch';

interface PatientSearchRegistrationProps {
  onPatientQueued: (
    patientUuid: string,
    patientData: SearchedPatient,
    priorityLevel: InitialPriority,
  ) => Promise<void> | void;
}

type RegistrationFormValues = z.input<typeof quickRegistrationSchema>;

const ageInputConstraints = { integer: true, max: MAX_PATIENT_AGE_YEARS, min: 0, nonNegative: true };

function getDefaultRegistrationValues(identifierType: string, isUnknown = false): Partial<RegistrationFormValues> {
  const name = isUnknown ? 'DESCONOCIDO' : '';

  return {
    isUnknown,
    givenName: name,
    familyName: name,
    familyName2: '',
    identifierType,
    identifier: '',
    nationality: '',
    arrivalDateTime: dayjs().format('YYYY-MM-DDTHH:mm'),
    communicationCondition: isUnknown ? '' : 'communicates',
    identificationStatus: isUnknown ? 'pending' : 'confirmed',
    responsibleType: '',
    // Nobody knows where an unidentified patient lives.
    district: isUnknown ? '' : 'NAPO',
    village: isUnknown ? '' : 'SANTA CLOTILDE',
    address: '',
  };
}

interface RegistrationSubmitError {
  status?: number;
  responseStatus?: number;
  message?: string;
  responseBody?: {
    error?: {
      message?: string;
    };
  };
}

function isSessionExpired(error: unknown): boolean {
  if (error === null || typeof error !== 'object') {
    return false;
  }

  const typedError = error as RegistrationSubmitError;
  const status = typedError.status ?? typedError.responseStatus;
  const lowerCaseMessage = `${typedError.message ?? ''} ${typedError.responseBody?.error?.message ?? ''}`.toLowerCase();

  return (
    status === 401 || status === 403 || lowerCaseMessage.includes('session') || lowerCaseMessage.includes('expired')
  );
}

function preventInvalidAgeKey(event: React.KeyboardEvent<HTMLInputElement>) {
  if (event.ctrlKey || event.metaKey || event.altKey) {
    return;
  }

  if (shouldPreventPlainNumberKey(event.key, ageInputConstraints)) {
    event.preventDefault();
  }
}

function preventInvalidAgePaste(event: React.ClipboardEvent<HTMLInputElement>) {
  if (shouldPreventPlainNumberPaste(event.clipboardData.getData('text'), ageInputConstraints)) {
    event.preventDefault();
  }
}

function getBirthdatePickerValue(value?: string) {
  const birthdate = value ? parsePatientBirthdate(value) : null;
  return birthdate ? (calendarDateToLocalDate(birthdate) ?? undefined) : undefined;
}

const PatientSearchRegistration: React.FC<PatientSearchRegistrationProps> = ({ onPatientQueued }) => {
  const { t } = useTranslation();
  const config = useConfig<Config>();
  const session = useSession();
  const canLinkResponsiblePerson = userHasAccess(['Add People', 'Add Relationships'], session?.user);
  const {
    data: nationalityOptions,
    error: nationalityOptionsError,
    isLoading: isLoadingNationalityOptions,
  } = useNationalityConceptAnswers(config.patientRegistration.nationalityConceptSetUuid);
  const allowedNationalityConceptUuids = useMemo(
    () => (nationalityOptions ? new Set(nationalityOptions.map((option) => option.uuid)) : undefined),
    [nationalityOptions],
  );
  const {
    data: insuranceTypeOptions,
    error: insuranceTypeOptionsError,
    isLoading: isLoadingInsuranceTypeOptions,
  } = useInsuranceTypeConceptAnswers(config.patientRegistration.insuranceTypeConceptSetUuid);

  // Search state
  const [searchTerm, setSearchTerm] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPatient, setSelectedPatient] = useState<SearchedPatient | null>(null);

  // Patient search hook
  const {
    data: searchResults,
    isLoading,
    fetchError,
    hasMore,
    isValidating,
    setPage,
    totalResults,
  } = usePatientSearch(searchQuery, false, !!searchQuery, 10);

  // Registration state
  const [isRegistering, setIsRegistering] = useState(false);
  const [showRegistrationForm, setShowRegistrationForm] = useState(false);
  const [isPatientUnknown, setIsPatientUnknown] = useState(false);
  const [registeredPatient, setRegisteredPatient] = useState<SearchedPatient | null>(null);

  // Priority state
  const [initialPriority, setInitialPriority] = useState<InitialPriority | undefined>('emergency');

  // Submitting state
  const [isSubmitting, setIsSubmitting] = useState(false);

  // The patient ready to be queued (either selected or registered)
  const readyPatient = selectedPatient || registeredPatient;
  const identityDocumentTypes = useMemo(
    () => getEmergencyIdentityDocumentTypes(config.patientRegistration),
    [config.patientRegistration],
  );

  // React Hook Form
  const {
    register,
    handleSubmit,
    formState: { errors },
    getValues,
    reset,
    setValue,
    control,
    watch,
  } = useForm<RegistrationFormValues, unknown, QuickRegistrationFormData>({
    resolver: zodResolver(quickRegistrationSchema),
    defaultValues: getDefaultRegistrationValues(config.patientRegistration.defaultIdentifierTypeUuid),
  });
  /** What was typed in the other mode, so choosing the wrong answer does not lose it. */
  const hiddenValues = useRef<Partial<RegistrationFormValues> | null>(null);
  const selectedResponsibleType = getResponsibleType(watch('responsibleType'));
  const hasResponsiblePerson = !selectedResponsibleType || !!selectedResponsibleType.relationshipTypeUuid;
  const selectedIdentifierType = watch('identifierType');
  const identifierValue = watch('identifier');
  const nationalityValue = watch('nationality');
  const nationalityWasAutoAssigned = useRef(false);
  const hasCompletedDni =
    !isPatientUnknown &&
    selectedIdentifierType === config.patientRegistration.defaultIdentifierTypeUuid &&
    isCompletedPeruDni(identifierValue);
  const canAutomaticallyAssignPeru =
    hasCompletedDni && allowedNationalityConceptUuids?.has(config.patientRegistration.peruNationalityConceptUuid);
  const shouldLockNationalityToPeru =
    Boolean(canAutomaticallyAssignPeru) &&
    (!nationalityValue || nationalityValue === config.patientRegistration.peruNationalityConceptUuid);

  useEffect(() => {
    const update = getAutomaticNationalityUpdate({
      currentNationality: nationalityValue,
      hasCompletedDni: Boolean(canAutomaticallyAssignPeru),
      isUnknown: isPatientUnknown,
      peruConceptUuid: config.patientRegistration.peruNationalityConceptUuid,
      wasAutoAssigned: nationalityWasAutoAssigned.current,
    });

    nationalityWasAutoAssigned.current = update.wasAutoAssigned;
    if (update.shouldUpdate) {
      setValue('nationality', update.nationality, { shouldDirty: true, shouldValidate: true });
    }
  }, [
    config.patientRegistration.peruNationalityConceptUuid,
    canAutomaticallyAssignPeru,
    isPatientUnknown,
    nationalityValue,
    setValue,
  ]);

  // Infinite scroll observer
  const observer = useRef<IntersectionObserver | null>(null);
  const loadingIconRef = useCallback(
    (node: HTMLDivElement | null) => {
      if (isValidating) return;
      if (observer.current) observer.current.disconnect();
      observer.current = new IntersectionObserver(
        (entries) => {
          if (entries[0].isIntersecting && hasMore) {
            setPage((page) => page + 1);
          }
        },
        { threshold: 0.75 },
      );
      if (node) observer.current.observe(node);
    },
    [isValidating, hasMore, setPage],
  );

  useEffect(() => {
    return () => {
      if (observer.current) observer.current.disconnect();
    };
  }, []);

  const handleClearSearch = useCallback(() => {
    setSearchTerm('');
    setSearchQuery('');
    setSelectedPatient(null);
    setRegisteredPatient(null);
    setShowRegistrationForm(false);
    setInitialPriority(undefined);
  }, []);

  const handleSelectPatient = useCallback((patient: SearchedPatient) => {
    setSelectedPatient(patient);
    setRegisteredPatient(null);
    setShowRegistrationForm(false);
  }, []);

  const handleDeselectPatient = useCallback(() => {
    setSelectedPatient(null);
    setRegisteredPatient(null);
    setInitialPriority(undefined);
  }, []);

  const handleOpenRegistrationForm = useCallback(
    (unknownPatient = false) => {
      nationalityWasAutoAssigned.current = false;
      setSelectedPatient(null);
      setRegisteredPatient(null);
      setShowRegistrationForm(true);
      setIsPatientUnknown(unknownPatient);
      hiddenValues.current = null;
      reset(getDefaultRegistrationValues(config.patientRegistration.defaultIdentifierTypeUuid, unknownPatient));
    },
    [config.patientRegistration.defaultIdentifierTypeUuid, reset],
  );

  // Debounced search
  useEffect(() => {
    if (searchTerm.length >= 2) {
      const timer = setTimeout(() => {
        setSearchQuery(searchTerm.trim());
        setShowRegistrationForm(false);
      }, 500);
      return () => clearTimeout(timer);
    } else if (searchTerm.length === 0) {
      setSearchQuery('');
    }
  }, [searchTerm]);

  // Unknown patient toggle
  const handleUnknownPatientToggle = useCallback(
    (event: { name: string }) => {
      const isUnknown = event.name === 'unknown';
      const currentValues = getValues();
      const { administrativeNotes, arrivalDateTime, companionAge, companionName, gender, responsibleType } =
        currentValues;

      // A field that is no longer shown must not reach the server: each mode keeps its own values.
      reset({
        ...(hiddenValues.current ??
          getDefaultRegistrationValues(config.patientRegistration.defaultIdentifierTypeUuid, isUnknown)),
        administrativeNotes,
        arrivalDateTime,
        companionAge,
        companionName,
        gender,
        responsibleType,
      });
      hiddenValues.current = nationalityWasAutoAssigned.current ? { ...currentValues, nationality: '' } : currentValues;
      nationalityWasAutoAssigned.current = false;
      setIsPatientUnknown(isUnknown);
    },
    [config.patientRegistration.defaultIdentifierTypeUuid, getValues, reset],
  );

  const onSubmitRegistration = useCallback(
    async (data: QuickRegistrationFormData) => {
      setIsRegistering(true);
      try {
        // Validate and build attributes before consuming an identifier from idgen.
        const attributes = buildEmergencyPatientAttributes(
          data,
          config.patientRegistration,
          allowedNationalityConceptUuids,
        );

        // 1. Generar OpenMRS ID vía idgen (needed early for unknown patient name)
        const idGenResponse = await generateIdentifier(config.patientRegistration.identifierSourceUuid);
        const openmrsId = idGenResponse.data.identifier;

        // 2. Determine patient name
        // For unknown patients, append OpenMRS ID to differentiate: "DESCONOCIDO (10045)"
        let givenName = data.givenName;
        let familyName = data.familyName;
        let familyName2 = data.familyName2 ?? '';
        if (data.isUnknown) {
          givenName = 'DESCONOCIDO';
          familyName = `(${openmrsId})`;
          familyName2 = '';
        }

        // 3. Calcular birthdate
        let calculatedBirthdate: string | undefined;
        let birthdateEstimated = true;
        if (data.birthdate) {
          calculatedBirthdate = data.birthdate;
          birthdateEstimated = false;
        } else if (data.yearsEstimated != null) {
          calculatedBirthdate = estimatePatientBirthdateFromAge(data.yearsEstimated) ?? undefined;
        }

        // 4. Construir array de identifiers
        const identifiers: Array<{
          identifier: string;
          identifierType: string;
          location: string;
          preferred: boolean;
        }> = [
          {
            identifier: openmrsId,
            identifierType: config.patientRegistration.openMrsIdIdentifierTypeUuid,
            location: config.patientRegistration.defaultLocationUuid,
            preferred: true,
          },
        ];

        // Si el usuario ingresó un documento de identidad, agregarlo como identifier clínico-administrativo.
        if (data.identifier) {
          identifiers.push({
            identifier: data.identifier,
            identifierType: data.identifierType || config.patientRegistration.defaultIdentifierTypeUuid,
            location: config.patientRegistration.defaultLocationUuid,
            preferred: false,
          });
        }

        // 6. Build address
        const addressObj: Record<string, string> = {
          country: 'PERU',
          address1: 'LORETO',
          stateProvince: 'MAYNAS',
        };
        if (data.district) addressObj.countyDistrict = data.district;
        if (data.village) addressObj.cityVillage = data.village;
        if (data.address) addressObj.address4 = data.address;

        // 7. Construir payload del paciente
        const personPayload: Record<string, unknown> = {
          names: [{ givenName, familyName, ...(familyName2 ? { familyName2 } : {}), preferred: true }],
          gender: data.gender,
          birthdateEstimated,
          attributes,
          ...(data.isUnknown ? {} : { addresses: [addressObj] }),
          dead: false,
        };
        if (calculatedBirthdate) {
          personPayload.birthdate = calculatedBirthdate;
        }

        const patientPayload = {
          person: personPayload,
          identifiers,
        };

        // 7. Crear paciente en el backend
        const response = await saveEmergencyPatient(patientPayload);
        const savedPatient = response.data;

        // 7.5. Vincular a quien acompaña o representa al paciente. Si el perfil no puede hacerlo o el
        // servidor falla, la atención sigue y el dato pasa a las observaciones de la visita.
        const responsiblePerson = buildEmergencyResponsiblePerson(data);
        let isResponsiblePersonLinked = false;
        if (responsiblePerson && canLinkResponsiblePerson) {
          try {
            await saveEmergencyResponsiblePerson(savedPatient.uuid, responsiblePerson);
            isResponsiblePersonLinked = true;
          } catch {
            showSnackbar({
              title: t('responsiblePersonNotSaved', 'No se pudo registrar al responsable'),
              subtitle: t(
                'responsiblePersonKeptInNotes',
                'Quedará en las observaciones de la visita. Regístrelo después en los datos del paciente.',
              ),
              kind: 'warning',
            });
          }
        }
        const administrativeNotes =
          responsiblePerson && !isResponsiblePersonLinked
            ? [data.administrativeNotes, describeEmergencyResponsiblePerson(data)].filter(Boolean).join('\n')
            : data.administrativeNotes;

        const savedPatientIdentifiers = Array.isArray(savedPatient.identifiers)
          ? savedPatient.identifiers
              .map((identifier) => ({
                uuid: identifier.uuid ?? '',
                identifier: identifier.identifier || identifier.display || '',
                identifierType: identifier.identifierType,
              }))
              .filter((identifier) => identifier.identifier)
          : [];

        const fallbackIdentifiers = identifiers.map(
          (id: { identifier: string; identifierType: string }, i: number) => ({
            uuid: `temp-${i}`,
            identifier: id.identifier,
            identifierType: {
              uuid: id.identifierType,
              display:
                i === 0
                  ? t('medicalRecordNumber', 'HCE / code')
                  : identityDocumentTypes.find((type) => type.value === id.identifierType)?.label,
            },
          }),
        );

        // 8. Mapear respuesta al formato SearchedPatient
        const displayName = [familyName, familyName2, givenName].filter(Boolean).join(' ');
        const newPatient = {
          uuid: savedPatient.uuid,
          display: savedPatient.display || displayName,
          identifiers: savedPatientIdentifiers.length > 0 ? savedPatientIdentifiers : fallbackIdentifiers,
          person: {
            age: data.yearsEstimated ?? undefined,
            gender: data.gender,
            birthdate: calculatedBirthdate,
            birthdateEstimated,
            display: displayName,
            personName: {
              givenName,
              familyName,
              familyName2: familyName2 || undefined,
              display: displayName,
            },
          },
          emergencyRegistrationContext: {
            arrivalDateTime: data.arrivalDateTime,
            communicationCondition: data.communicationCondition,
            identificationStatus: data.identificationStatus,
            responsibleType: data.responsibleType,
            companionName: data.companionName,
            administrativeNotes,
          },
        };

        showSnackbar({
          title: t('patientRegistered', 'Paciente registrado'),
          subtitle: displayName,
          kind: 'success',
          timeoutInMs: 3000,
        });

        setRegisteredPatient(newPatient);
        setShowRegistrationForm(false);
      } catch (error: unknown) {
        const isExpiredSession = isSessionExpired(error);

        showSnackbar({
          title: t('errorRegisteringPatient', 'Error al registrar paciente'),
          subtitle: isExpiredSession
            ? t('sessionExpiredError', 'Tu sesión ha expirado. Por favor inicia sesión nuevamente.')
            : getUserFacingErrorMessage(
                error,
                t('patientRegistrationFailedMessage', 'No se pudo registrar al paciente. Intente nuevamente.'),
                { logContext: 'Emergency patient registration' },
              ),
          kind: 'error',
        });
      } finally {
        setIsRegistering(false);
      }
    },
    [t, config, identityDocumentTypes, allowedNationalityConceptUuids, canLinkResponsiblePerson],
  );

  const handleSendToQueue = useCallback(async () => {
    if (!readyPatient || !initialPriority) return;
    setIsSubmitting(true);
    try {
      await onPatientQueued(readyPatient.uuid, readyPatient, initialPriority);
    } finally {
      setIsSubmitting(false);
    }
  }, [readyPatient, initialPriority, onPatientQueued]);

  const genderLabels: Record<string, string> = {
    M: t('male', 'Masculino'),
    F: t('female', 'Femenino'),
    U: t('undetermined', 'No determinado'),
  };
  const maximumBirthdate = new Date();
  const oldestAllowedBirthdate = getOldestAllowedPatientBirthdate(getLocalCalendarDate(maximumBirthdate));
  const minimumBirthdate = oldestAllowedBirthdate
    ? (calendarDateToLocalDate(oldestAllowedBirthdate) ?? undefined)
    : undefined;

  return (
    <div className={styles.container}>
      <Stack gap={5}>
        {/* Header */}
        <div className={styles.header}>
          <h4>{t('quickEmergencyRegistration', 'Registro rápido de emergencias')}</h4>
          <p className={styles.subtitle}>
            {t(
              'searchOrRegisterDescription',
              'Busque un paciente existente o registre uno nuevo para enviarlo a la cola de triaje.',
            )}
          </p>
        </div>

        {/* Search Section - hidden when patient is ready */}
        {!readyPatient && (
          <>
            <Layer className={styles.searchSection}>
              <label className={styles.searchLabel} htmlFor="patient-search" id="patient-search-label">
                {t('searchPatient', 'Buscar paciente')}
              </label>
              <Search
                id="patient-search"
                aria-labelledby="patient-search-label"
                labelText={t('searchPatient', 'Buscar paciente')}
                placeholder={t('enterNameIdOrDni', 'Nombre, HCE o documento')}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                size="md"
                closeButtonLabelText={t('clearSearch', 'Limpiar')}
                onClear={handleClearSearch}
              />
              {isLoading && <InlineLoading description={t('searchingPatients', 'Buscando...')} />}
              <div className={styles.quickActions}>
                <Button kind="primary" renderIcon={UserFollow} onClick={() => handleOpenRegistrationForm()} size="md">
                  {t('registerNewPatient', 'Registrar nuevo paciente')}
                </Button>
                <Button
                  kind="secondary"
                  renderIcon={UserFollow}
                  onClick={() => handleOpenRegistrationForm(true)}
                  size="md"
                >
                  {t('registerUnidentifiedPatientShort', 'Sin identificar o sin poder comunicarse')}
                </Button>
              </div>
            </Layer>

            {/* Search Results */}
            {searchQuery && searchResults && searchResults.length > 0 && (
              <div className={styles.resultsSection}>
                <p className={styles.resultsCount}>
                  {t('resultsFound', '{{count}} resultado(s)', { count: totalResults })}
                </p>
                <Stack as="ul" gap={3} className={styles.patientResults}>
                  {searchResults.map((patient) => {
                    const preferredIdentifier = getPreferredIdentifier(patient.identifiers ?? []);

                    return (
                      <li key={patient.uuid}>
                        <button
                          type="button"
                          className={styles.patientResult}
                          onClick={() => handleSelectPatient(patient)}
                        >
                          <User size={24} className={styles.patientIcon} />
                          <span className={styles.patientResultInfo}>
                            <span className={styles.patientResultName}>
                              {patient.person?.personName?.display || patient.display}
                            </span>
                            <span className={styles.patientResultMeta}>
                              <span>{patient.person?.birthdate ? (age(patient.person.birthdate) ?? '?') : '?'}</span>
                              <span>{genderLabels[patient.person?.gender ?? ''] ?? t('unknown', 'Desconocido')}</span>
                              {preferredIdentifier && (
                                <span>
                                  {preferredIdentifier.identifierType?.display}: {preferredIdentifier.identifier}
                                </span>
                              )}
                            </span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </Stack>
                {hasMore && (
                  <div className={styles.loadingIcon} ref={loadingIconRef}>
                    <Loading withOverlay={false} small />
                  </div>
                )}
              </div>
            )}

            {/* No Results */}
            {searchQuery && !isLoading && searchResults && searchResults.length === 0 && !showRegistrationForm && (
              <Stack gap={4}>
                <InlineNotification
                  kind="warning"
                  lowContrast
                  hideCloseButton
                  title={t('patientNotFound', 'Paciente no encontrado')}
                  subtitle={t('noResultsFor', 'Sin resultados para "{{term}}"', { term: searchQuery })}
                />
                <Button kind="tertiary" renderIcon={UserFollow} onClick={() => handleOpenRegistrationForm()} size="md">
                  {t('registerNewPatient', 'Registrar nuevo paciente')}
                </Button>
              </Stack>
            )}

            {/* Error */}
            {fetchError && (
              <InlineNotification
                kind="error"
                lowContrast
                hideCloseButton
                title={t('errorSearching', 'Error en búsqueda')}
                subtitle={getUserFacingErrorMessage(
                  fetchError,
                  t('errorSearchingMessage', 'No se pudo completar la búsqueda. Intente nuevamente.'),
                  { logContext: 'Emergency patient search' },
                )}
              />
            )}

            {/* Quick Registration Form */}
            {showRegistrationForm && (
              <Layer>
                <Tile className={styles.registrationTile}>
                  <Stack gap={5}>
                    <div className={styles.registrationHeader}>
                      <UserFollow size={20} />
                      <h5>{t('quickRegistration', 'Registro rápido')}</h5>
                    </div>

                    <InlineNotification
                      kind="info"
                      lowContrast
                      hideCloseButton
                      subtitle={t('emergencyNote', 'Datos mínimos para emergencia. El perfil se completa después.')}
                    />

                    <Form onSubmit={handleSubmit(onSubmitRegistration)}>
                      <Stack gap={4}>
                        {/* Unknown patient toggle */}
                        <div className={styles.unknownPatientSection}>
                          <span className={styles.label01}>{t('nameKnown', '¿Se conoce el nombre?')}</span>
                          <ContentSwitcher
                            size="sm"
                            className={styles.contentSwitcher}
                            selectedIndex={isPatientUnknown ? 1 : 0}
                            onChange={handleUnknownPatientToggle}
                          >
                            <Switch name="known" text={t('yes', 'Sí')} />
                            <Switch name="unknown" text={t('no', 'No')} />
                          </ContentSwitcher>
                        </div>

                        {isPatientUnknown && (
                          <InlineNotification
                            kind="warning"
                            lowContrast
                            hideCloseButton
                            subtitle={t(
                              'unknownWarning',
                              'Se registrará como DESCONOCIDO. Puede actualizarse después.',
                            )}
                          />
                        )}

                        <fieldset className={styles.formSection}>
                          <legend className={styles.sectionTitle}>{t('intakeContext', 'Contexto de ingreso')}</legend>
                          <div className={styles.fieldRow}>
                            <TextInput
                              id="arrivalDateTime"
                              type="datetime-local"
                              labelText={t('arrivalDateTime', 'Fecha/hora de ingreso') + ' *'}
                              invalid={!!errors.arrivalDateTime}
                              invalidText={errors.arrivalDateTime?.message}
                              disabled={isRegistering}
                              {...register('arrivalDateTime')}
                            />
                            <Controller
                              name="identificationStatus"
                              control={control}
                              render={({ field }) => (
                                <Select
                                  id="identificationStatus"
                                  labelText={t('identificationStatus', 'Estado de identificación')}
                                  disabled={isRegistering}
                                  value={field.value || (isPatientUnknown ? 'pending' : 'confirmed')}
                                  onChange={(e) => field.onChange(e.target.value)}
                                >
                                  {identificationStatusOptions.map((option) => (
                                    <SelectItem
                                      key={option.value}
                                      value={option.value}
                                      text={identificationStatusLabels[option.value]}
                                    />
                                  ))}
                                </Select>
                              )}
                            />
                          </div>
                          <Controller
                            name="communicationCondition"
                            control={control}
                            render={({ field }) => (
                              <Select
                                id="communicationCondition"
                                labelText={t('communicationCondition', 'Condición de comunicación') + ' *'}
                                invalid={!!errors.communicationCondition}
                                invalidText={errors.communicationCondition?.message}
                                disabled={isRegistering}
                                value={field.value || ''}
                                onChange={(e) => field.onChange(e.target.value)}
                              >
                                <SelectItem value="" text={t('select', 'Seleccionar')} />
                                {communicationConditions.map((option) => (
                                  <SelectItem key={option.value} value={option.value} text={option.label} />
                                ))}
                              </Select>
                            )}
                          />
                          <TextArea
                            id="administrativeNotes"
                            labelText={t('administrativeNotes', 'Observaciones administrativas')}
                            rows={3}
                            maxCount={500}
                            enableCounter
                            invalid={!!errors.administrativeNotes}
                            invalidText={errors.administrativeNotes?.message}
                            disabled={isRegistering}
                            {...register('administrativeNotes')}
                          />
                        </fieldset>

                        {/* ── Identificación ── */}
                        {!isPatientUnknown && (
                          <fieldset className={styles.formSection}>
                            <legend className={styles.sectionTitle}>{t('identification', 'Identificación')}</legend>
                            <div className={styles.fieldRow}>
                              <TextInput
                                id="familyName"
                                labelText={t('paternalLastName', 'Apellido Paterno') + ' *'}
                                placeholder={t('enterPaternalLastName', 'Apellido paterno')}
                                invalid={!!errors.familyName}
                                invalidText={errors.familyName?.message}
                                disabled={isRegistering}
                                {...register('familyName')}
                              />
                              <TextInput
                                id="familyName2"
                                labelText={t('maternalLastName', 'Apellido Materno')}
                                placeholder={t('enterMaternalLastName', 'Apellido materno')}
                                disabled={isRegistering}
                                {...register('familyName2')}
                              />
                            </div>
                            <TextInput
                              id="givenName"
                              labelText={t('firstName', 'Primer Nombre') + ' *'}
                              placeholder={t('enterFirstName', 'Primer nombre')}
                              invalid={!!errors.givenName}
                              invalidText={errors.givenName?.message}
                              disabled={isRegistering}
                              {...register('givenName')}
                            />
                            <div className={styles.fieldRowDateGender}>
                              <Controller
                                name="birthdate"
                                control={control}
                                render={({ field }) => (
                                  <OpenmrsDatePicker
                                    id="birthdate"
                                    labelText={t('birthdate', 'Fecha nac.')}
                                    minDate={minimumBirthdate}
                                    maxDate={maximumBirthdate}
                                    value={getBirthdatePickerValue(field.value)}
                                    onChange={(date: Date) => {
                                      field.onChange(dayjs(date).format('YYYY-MM-DD'));
                                    }}
                                    isInvalid={!!errors.birthdate}
                                    invalidText={errors.birthdate?.message}
                                    isDisabled={isRegistering}
                                  />
                                )}
                              />
                              <Controller
                                name="gender"
                                control={control}
                                render={({ field }) => (
                                  <Select
                                    id="gender"
                                    labelText={t('gender', 'Sexo') + ' *'}
                                    invalid={!!errors.gender}
                                    invalidText={errors.gender?.message}
                                    disabled={isRegistering}
                                    value={field.value || ''}
                                    onChange={(e) => field.onChange(e.target.value)}
                                  >
                                    <SelectItem value="" text="..." />
                                    <SelectItem value="M" text={t('male', 'Masculino')} />
                                    <SelectItem value="F" text={t('female', 'Femenino')} />
                                    <SelectItem value="U" text={t('undetermined', 'No determinado')} />
                                  </Select>
                                )}
                              />
                            </div>
                            <div className={styles.fieldRow}>
                              <Controller
                                name="identifierType"
                                control={control}
                                render={({ field }) => (
                                  <Select
                                    id="identifierType"
                                    labelText={t('identityDocumentType', 'Tipo de documento')}
                                    disabled={isRegistering}
                                    value={field.value || config.patientRegistration.defaultIdentifierTypeUuid}
                                    onChange={(event) => {
                                      field.onChange(event.target.value);
                                    }}
                                  >
                                    {identityDocumentTypes.map((type) => (
                                      <SelectItem key={type.value} value={type.value} text={type.label} />
                                    ))}
                                  </Select>
                                )}
                              />
                              <TextInput
                                id="identifier"
                                labelText={t('identityDocumentOptional', 'Documento de identidad (opcional)')}
                                placeholder={t('enterIdentityDocument', 'Ingrese documento de identidad')}
                                invalid={!!errors.identifier}
                                invalidText={errors.identifier?.message}
                                disabled={isRegistering}
                                {...register('identifier')}
                              />
                            </div>
                            <Controller
                              name="nationality"
                              control={control}
                              render={({ field }) => (
                                <EmergencyNationalityField
                                  value={field.value}
                                  options={nationalityOptions}
                                  isLoading={isLoadingNationalityOptions}
                                  error={nationalityOptionsError}
                                  invalidText={errors.nationality?.message}
                                  disabled={isRegistering || shouldLockNationalityToPeru}
                                  nationalityWasAutoAssigned={nationalityWasAutoAssigned}
                                  onChange={field.onChange}
                                />
                              )}
                            />
                          </fieldset>
                        )}

                        {/* Solo Sexo y Edad para paciente desconocido */}
                        {isPatientUnknown && (
                          <div className={styles.fieldRow}>
                            <Controller
                              name="gender"
                              control={control}
                              render={({ field }) => (
                                <Select
                                  id="gender-unknown"
                                  labelText={t('gender', 'Sexo') + ' *'}
                                  invalid={!!errors.gender}
                                  invalidText={errors.gender?.message}
                                  disabled={isRegistering}
                                  value={field.value || ''}
                                  onChange={(e) => field.onChange(e.target.value)}
                                >
                                  <SelectItem value="" text="..." />
                                  <SelectItem value="M" text={t('male', 'Masculino')} />
                                  <SelectItem value="F" text={t('female', 'Femenino')} />
                                  <SelectItem value="U" text={t('undetermined', 'No determinado')} />
                                </Select>
                              )}
                            />
                            <TextInput
                              id="yearsEstimated"
                              type="number"
                              labelText={t('estimatedAge', 'Edad est. (años)')}
                              placeholder={t('enterAge', 'Años')}
                              invalid={!!errors.yearsEstimated}
                              invalidText={errors.yearsEstimated?.message}
                              disabled={isRegistering}
                              onKeyDown={preventInvalidAgeKey}
                              onPaste={preventInvalidAgePaste}
                              min={ageInputConstraints.min}
                              max={ageInputConstraints.max}
                              {...register('yearsEstimated', {
                                setValueAs: (value) =>
                                  value === ''
                                    ? undefined
                                    : (validatePlainNumberInput(value, ageInputConstraints).parsedValue ?? value),
                              })}
                            />
                          </div>
                        )}

                        {/* ── Ubicación ── */}
                        {!isPatientUnknown && (
                          <fieldset className={styles.formSection}>
                            <legend className={styles.sectionTitle}>{t('location', 'Ubicación')}</legend>
                            <div className={styles.fieldRow3}>
                              <TextInput
                                id="district"
                                labelText={t('district', 'Distrito')}
                                disabled={isRegistering}
                                {...register('district')}
                              />
                              <TextInput
                                id="village"
                                labelText={t('village', 'C. Poblado')}
                                placeholder={t('enterVillage', 'Centro poblado')}
                                disabled={isRegistering}
                                {...register('village')}
                              />
                              <TextInput
                                id="address"
                                labelText={t('address', 'Dirección')}
                                placeholder={t('enterAddress', 'Dirección')}
                                disabled={isRegistering}
                                {...register('address')}
                              />
                            </div>
                          </fieldset>
                        )}

                        {/* ── Seguro ── */}
                        {!isPatientUnknown && (
                          <fieldset className={styles.formSection}>
                            <legend className={styles.sectionTitle}>{t('insurance', 'Seguro')}</legend>
                            <div className={styles.fieldRow}>
                              <Controller
                                name="insuranceType"
                                control={control}
                                render={({ field }) => (
                                  <Select
                                    id="insuranceType"
                                    labelText={t('insuranceType', 'Tipo')}
                                    disabled={
                                      isRegistering || isLoadingInsuranceTypeOptions || !!insuranceTypeOptionsError
                                    }
                                    value={field.value || ''}
                                    onChange={(e) => field.onChange(e.target.value)}
                                  >
                                    <SelectItem
                                      value=""
                                      text={
                                        insuranceTypeOptionsError
                                          ? t('insuranceCatalogUnavailable', 'Catálogo de seguros no disponible')
                                          : isLoadingInsuranceTypeOptions
                                            ? t('loadingInsuranceTypes', 'Cargando tipos de seguro...')
                                            : t('select', 'Seleccionar')
                                      }
                                    />
                                    {(insuranceTypeOptions ?? []).map((option) => (
                                      <SelectItem key={option.uuid} value={option.uuid} text={option.display} />
                                    ))}
                                  </Select>
                                )}
                              />
                              <TextInput
                                id="insuranceCode"
                                labelText={t('insuranceCode', 'Código')}
                                placeholder={t('enterInsuranceCode', 'Código de seguro')}
                                disabled={isRegistering}
                                {...register('insuranceCode')}
                              />
                            </div>
                          </fieldset>
                        )}

                        {/* ── Acompañante / Responsable ── */}
                        <fieldset className={styles.formSection}>
                          <legend className={styles.sectionTitle}>{t('companion', 'Acompañante / Responsable')}</legend>
                          <Controller
                            name="responsibleType"
                            control={control}
                            render={({ field }) => (
                              <Select
                                id="responsibleType"
                                labelText={t('responsibleType', 'Tipo de responsable') + (isPatientUnknown ? ' *' : '')}
                                invalid={!!errors.responsibleType}
                                invalidText={errors.responsibleType?.message}
                                disabled={isRegistering}
                                value={field.value || ''}
                                onChange={(e) => field.onChange(e.target.value)}
                              >
                                <SelectItem value="" text={t('select', 'Seleccionar')} />
                                {responsibleTypes.map((option) => (
                                  <SelectItem key={option.value} value={option.value} text={option.label} />
                                ))}
                              </Select>
                            )}
                          />
                          {hasResponsiblePerson && (
                            <div className={styles.fieldRow}>
                              <TextInput
                                id="companionName"
                                labelText={t('companionName', 'Nombre completo') + (isPatientUnknown ? ' *' : '')}
                                placeholder={t('enterCompanionName', 'Nombre del acompañante')}
                                invalid={!!errors.companionName}
                                invalidText={errors.companionName?.message}
                                disabled={isRegistering}
                                {...register('companionName')}
                              />
                              <TextInput
                                id="companionAge"
                                type="number"
                                labelText={t('companionAge', 'Edad')}
                                placeholder={t('enterCompanionAge', 'Años')}
                                disabled={isRegistering}
                                invalid={!!errors.companionAge}
                                invalidText={errors.companionAge?.message}
                                onKeyDown={preventInvalidAgeKey}
                                onPaste={preventInvalidAgePaste}
                                min={ageInputConstraints.min}
                                max={ageInputConstraints.max}
                                {...register('companionAge')}
                              />
                            </div>
                          )}
                        </fieldset>

                        <div className={styles.formActions}>
                          <Button
                            kind="secondary"
                            size="md"
                            onClick={() => {
                              setShowRegistrationForm(false);
                              setIsPatientUnknown(false);
                              reset();
                            }}
                            disabled={isRegistering}
                          >
                            {t('cancel', 'Cancelar')}
                          </Button>
                          <Button type="submit" size="md" disabled={isRegistering}>
                            {isRegistering ? (
                              <InlineLoading description={t('registering', 'Registrando...')} />
                            ) : (
                              t('registerPatient', 'Registrar paciente')
                            )}
                          </Button>
                        </div>
                      </Stack>
                    </Form>
                  </Stack>
                </Tile>
              </Layer>
            )}
          </>
        )}

        {/* Selected/Registered Patient Card */}
        {readyPatient && (
          <Layer>
            <Tile className={styles.patientFoundTile}>
              <div className={styles.selectedPatientRow}>
                <div className={styles.patientInfo}>
                  <CheckmarkFilled size={20} className={styles.successIcon} />
                  <User size={24} />
                  <div>
                    <p className={styles.patientResultName}>
                      {readyPatient.person?.personName?.display || readyPatient.person?.display || readyPatient.display}
                    </p>
                    <div className={styles.patientResultMeta}>
                      {readyPatient.person?.birthdate && <span>{age(readyPatient.person.birthdate)}</span>}
                      {readyPatient.person?.gender && (
                        <span>{genderLabels[readyPatient.person.gender] ?? t('unknown', 'Desconocido')}</span>
                      )}
                      {readyPatient.identifiers?.[0] && (
                        <Tag type="blue" size="sm">
                          {readyPatient.identifiers[0].identifier}
                        </Tag>
                      )}
                    </div>
                  </div>
                </div>
                <Button kind="ghost" size="sm" onClick={handleDeselectPatient}>
                  {t('change', 'Cambiar')}
                </Button>
              </div>
            </Tile>
          </Layer>
        )}

        {/* Initial Priority Selector - only when patient is ready */}
        {readyPatient && (
          <InitialPrioritySelector value={initialPriority} onChange={setInitialPriority} disabled={isSubmitting} />
        )}

        {/* Submit Button */}
        {readyPatient && (
          <div className={styles.submitActions}>
            <Button
              kind="primary"
              size="lg"
              renderIcon={SendFilled}
              onClick={handleSendToQueue}
              disabled={!initialPriority || isSubmitting}
              className={styles.submitButton}
            >
              {isSubmitting ? (
                <InlineLoading description={t('sending', 'Enviando...')} />
              ) : initialPriority === 'emergency' ? (
                t('sendToImmediateAttention', 'Enviar a atención inmediata')
              ) : (
                t('sendToTriageQueue', 'Enviar a cola de triaje')
              )}
            </Button>
          </div>
        )}
      </Stack>
    </div>
  );
};

export default PatientSearchRegistration;
