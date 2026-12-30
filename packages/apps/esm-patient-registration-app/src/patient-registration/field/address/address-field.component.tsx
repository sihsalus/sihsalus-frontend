import { InlineNotification, SkeletonText } from '@carbon/react';
import { useConfig, useConnectivity } from '@openmrs/esm-framework';
import React, { useContext, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { type RegistrationConfig } from '../../../config-schema';
import { moduleName } from '../../../constants';
import { ResourcesContext } from '../../../offline.resources';
import { Input } from '../../input/basic-input/input/input.component';
import { PatientRegistrationContext } from '../../patient-registration-context';
import {
  addressUbigeoField,
  addressUbigeoPathField,
  addressUbigeoPathSeparator,
} from '../../patient-registration-utils';
import { isUnidentifiedPatient } from '../../validation/patient-registration-validation';
import { validateRequiredField } from '../../validation/required-field-validation';
import styles from '../field.scss';
import { useOrderedAddressHierarchyLevels } from './address-hierarchy.resource';
import AddressHierarchyLevels from './address-hierarchy-levels.component';
import AddressSearchComponent from './address-search.component';
import { type AddressFieldDefinition } from './address-types';

const peruAddressDefaults = {
  country: 'Perú',
};

const peruAddressFieldLabels: Record<string, { defaultValue: string; translationKey: string }> = {
  address1: { defaultValue: 'Department', translationKey: 'address1AddressFieldLabel' },
  address3: { defaultValue: 'Neighborhood', translationKey: 'address3AddressFieldLabel' },
  address4: { defaultValue: 'Address', translationKey: 'address4AddressFieldLabel' },
  cityVillage: { defaultValue: 'Population center', translationKey: 'cityVillageAddressFieldLabel' },
  country: { defaultValue: 'Country', translationKey: 'countryAddressFieldLabel' },
  countyDistrict: { defaultValue: 'District', translationKey: 'countyDistrictAddressFieldLabel' },
  stateProvince: { defaultValue: 'Province', translationKey: 'stateProvinceAddressFieldLabel' },
};

function getStoredUbigeoPathSegments(storedUbigeoPath: string) {
  const path = storedUbigeoPath.includes(addressUbigeoPathSeparator)
    ? storedUbigeoPath
    : storedUbigeoPath.replaceAll('&gt;', '>').replaceAll(' > ', addressUbigeoPathSeparator);

  return path
    .split(addressUbigeoPathSeparator)
    .map((segment) => segment.trim())
    .filter(Boolean);
}

interface AddressComponentProps {
  additionalFields?: React.ReactNode;
  applyDefaults?: boolean;
  fieldPrefix?: 'address' | 'birthAddress';
  forceOptionalFields?: boolean;
  headingDefault?: string;
  headingKey?: string;
  /** For a second address of the same field on the page: two controls with one id lose their labels. */
  idPrefix?: string;
  searchLabelDefault?: string;
  searchLabelKey?: string;
}

export const AddressComponent: React.FC<AddressComponentProps> = ({
  additionalFields,
  applyDefaults = true,
  fieldPrefix = 'address',
  forceOptionalFields = false,
  headingDefault = 'Address',
  headingKey = 'addressHeader',
  idPrefix = fieldPrefix,
  searchLabelDefault = 'Address',
  searchLabelKey = 'addressHeader',
}) => {
  const selected = '';
  const { t } = useTranslation(moduleName);
  const { addressTemplate, addressTemplateError, isLoadingAddressTemplate } = useContext(ResourcesContext);
  const addressLayout = useMemo(() => {
    if (!addressTemplate?.lines) {
      return [];
    }

    const allFields = addressTemplate?.lines?.flat();
    const fields = allFields?.filter(({ isToken }) => isToken === 'IS_ADDR_TOKEN');
    const allRequiredFields = Object.fromEntries(addressTemplate?.requiredElements?.map((curr) => [curr, curr]) || []);
    return fields.map(({ displayText, codeName }) => {
      const peruLabel = peruAddressFieldLabels[codeName];

      return {
        id: codeName,
        name: codeName,
        label: peruLabel ? t(peruLabel.translationKey, peruLabel.defaultValue) : displayText,
        required: Boolean(allRequiredFields[codeName]),
      };
    });
  }, [addressTemplate, t]);

  const config = useConfig<RegistrationConfig>();
  const isOnline = useConnectivity();
  const {
    fieldConfigurations: {
      address: {
        useAddressHierarchy: { enabled: addressHierarchyEnabled, useQuickSearch, searchAddressByLevel },
      },
    },
  } = config;

  const { inEditMode, setFieldValue, values } = useContext(PatientRegistrationContext);
  const addressValues = values[fieldPrefix] ?? {};
  // Nobody can tell where an unidentified patient lives, and that must not stop the registration.
  const isOptional = forceOptionalFields || isUnidentifiedPatient(values, config);
  const { orderedFields, requiredFields, isLoadingFieldOrder, errorFetchingFieldOrder } =
    useOrderedAddressHierarchyLevels();
  const hasAddressTemplate = !!addressTemplate?.lines?.length;
  const isAddressTemplateLoading =
    isLoadingAddressTemplate ||
    (isLoadingAddressTemplate === undefined && !addressTemplateError && !hasAddressTemplate);
  const addressFields = useMemo<Array<AddressFieldDefinition>>(
    () =>
      addressLayout.map((field) => ({
        ...field,
        required:
          !isOptional && (field.required || (addressHierarchyEnabled && (requiredFields?.has(field.name) ?? false))),
      })),
    [addressHierarchyEnabled, addressLayout, isOptional, requiredFields],
  );

  useEffect(() => {
    if (!applyDefaults || !addressFields.length) {
      return;
    }

    const availableAddressFields = new Set<string>(addressFields.map((field) => field.name));
    const defaults = {
      ...(inEditMode ? {} : peruAddressDefaults),
      ...(addressTemplate?.elementDefaults ?? {}),
    };

    Object.entries(defaults).forEach(([name, defaultValue]) => {
      if (availableAddressFields.has(name) && defaultValue && !Object.hasOwn(addressValues, name)) {
        setFieldValue(`${fieldPrefix}.${name}`, defaultValue);
      }
    });
  }, [
    addressFields,
    addressTemplate?.elementDefaults,
    addressValues,
    applyDefaults,
    fieldPrefix,
    inEditMode,
    setFieldValue,
  ]);

  const orderedAddressFields = useMemo(() => {
    if (isLoadingFieldOrder || errorFetchingFieldOrder) {
      return [];
    }

    if (!orderedFields?.length) {
      return addressFields;
    }

    const orderMap = Object.fromEntries(orderedFields.map((field, indx) => [field, indx]));

    return [...addressFields].sort(
      (existingField1, existingField2) =>
        (orderMap[existingField1.name] ?? Number.MAX_SAFE_INTEGER) -
        (orderMap[existingField2.name] ?? Number.MAX_SAFE_INTEGER),
    );
  }, [isLoadingFieldOrder, errorFetchingFieldOrder, orderedFields, addressFields]);

  useEffect(() => {
    const storedUbigeo = addressValues[addressUbigeoField];
    const storedUbigeoPath = addressValues[addressUbigeoPathField];

    if (!storedUbigeo && !storedUbigeoPath) {
      return;
    }

    if (!storedUbigeoPath || !orderedAddressFields.length) {
      return;
    }

    const storedPathSegments = getStoredUbigeoPathSegments(storedUbigeoPath);
    const currentPath = orderedAddressFields
      .slice(0, storedPathSegments.length)
      .map((field) => addressValues[field.name])
      .filter(Boolean)
      .join(addressUbigeoPathSeparator);

    if (currentPath !== storedPathSegments.join(addressUbigeoPathSeparator)) {
      setFieldValue(`${fieldPrefix}.${addressUbigeoField}`, '', false);
      setFieldValue(`${fieldPrefix}.${addressUbigeoPathField}`, '', false);
    }
  }, [addressValues, fieldPrefix, orderedAddressFields, setFieldValue]);

  if (isAddressTemplateLoading) {
    return (
      <AddressComponentContainer
        additionalFields={additionalFields}
        headingDefault={headingDefault}
        headingKey={headingKey}
      >
        <div role="progressbar">
          <SkeletonText />
        </div>
      </AddressComponentContainer>
    );
  }

  if (!hasAddressTemplate) {
    return (
      <AddressComponentContainer
        additionalFields={additionalFields}
        headingDefault={headingDefault}
        headingKey={headingKey}
      >
        <InlineNotification
          style={{ margin: '0', minWidth: '100%' }}
          kind={addressTemplateError ? 'error' : 'warning'}
          lowContrast={true}
          title={t('addressFieldsUnavailableTitle', 'Address fields unavailable')}
          subtitle={t(
            'addressFieldsUnavailableSubtitle',
            'Refresh the page. If the problem continues, check that the address template is configured and that your session is active.',
          )}
        />
      </AddressComponentContainer>
    );
  }

  // The list of places only helps to type the address: without it, the address is still recorded by hand.
  if (!addressHierarchyEnabled || !isOnline || errorFetchingFieldOrder) {
    return (
      <AddressComponentContainer
        additionalFields={additionalFields}
        headingDefault={headingDefault}
        headingKey={headingKey}
      >
        {addressHierarchyEnabled && isOnline ? (
          <InlineNotification
            className={styles.addressListUnavailable}
            hideCloseButton
            kind="warning"
            lowContrast
            title={t('addressListUnavailableTitle', 'The list of places is not available')}
            subtitle={t('addressListUnavailableSubtitle', 'Type the address.')}
          />
        ) : null}
        {addressFields.map((attributes) => (
          <Input
            key={`${fieldPrefix}_input_${attributes.name}`}
            name={`${fieldPrefix}.${attributes.name}`}
            labelText={t(attributes.label)}
            id={`${idPrefix}.${attributes.name}`}
            value={selected}
            required={attributes.required}
            validate={attributes.required ? validateRequiredField : undefined}
          />
        ))}
      </AddressComponentContainer>
    );
  }

  if (isLoadingFieldOrder) {
    return (
      <AddressComponentContainer
        additionalFields={additionalFields}
        headingDefault={headingDefault}
        headingKey={headingKey}
      >
        <SkeletonText />
      </AddressComponentContainer>
    );
  }

  return (
    <AddressComponentContainer
      additionalFields={additionalFields}
      headingDefault={headingDefault}
      headingKey={headingKey}
    >
      {useQuickSearch && (
        <AddressSearchComponent
          addressLayout={orderedAddressFields}
          fieldPrefix={fieldPrefix}
          labelDefault={searchLabelDefault}
          labelKey={searchLabelKey}
        />
      )}
      {searchAddressByLevel ? (
        <AddressHierarchyLevels
          orderedAddressFields={orderedAddressFields}
          fieldPrefix={fieldPrefix}
          idPrefix={idPrefix}
        />
      ) : (
        orderedAddressFields.map((attributes) => (
          <Input
            key={`${fieldPrefix}_input_${attributes.name}`}
            name={`${fieldPrefix}.${attributes.name}`}
            labelText={t(attributes.label)}
            id={`${idPrefix}.${attributes.name}`}
            value={selected}
            required={attributes.required}
            validate={attributes.required ? validateRequiredField : undefined}
          />
        ))
      )}
    </AddressComponentContainer>
  );
};

const AddressComponentContainer: React.FC<{
  additionalFields?: React.ReactNode;
  children: React.ReactNode;
  headingDefault: string;
  headingKey: string;
}> = ({ additionalFields, children, headingDefault, headingKey }) => {
  const { t } = useTranslation(moduleName);
  return (
    <div className={styles.fullWidthInDesktopView}>
      <h4 className={styles.productiveHeading02Light}>{t(headingKey, headingDefault)}</h4>
      <div className={styles.addressFieldGrid}>
        {children}
        {additionalFields}
      </div>
    </div>
  );
};
